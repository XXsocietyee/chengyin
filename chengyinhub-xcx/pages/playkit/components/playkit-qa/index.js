// cy-playkit-qa · 三种问答共用一屏(原型真源:模板编辑页 v2 · playkit qa)
//
// mode: type 打字 / pick 选项 / shot 拍照。三种的差别只在中间那一块,题面、附件、
// 反馈、限时、次数、判定屏全是一样的 —— 铺成三个组件的话,同一处改动要改三遍。
//
// 三条规则不是随手定的:
//   · **答错保留输入并全选**(F02)。玩家多半只差一两个字,直接改比重打省事;服务端按错答表回一句话,
//     显示在输入框下方,没有回复才用兜底句;
//   · **单选先选、可以换、按「确认」才提交**(F04,照 Duolingo)。确认后才锁定;
//   · **次数按「选项数 - 1」封顶**。三个选项给三次错等于白给 —— 错满两次之后
//     剩下的那个必然是答案,第三次不是机会是走过场;
//   · **答错不算通关**。次数用完就是失败,不给「差不多也算」。
//
// ★ 正确答案永远不下发。这里收到的 options 里没有对错位,判定要么由服务端回,
// 要么(打字题)由服务端比对 —— 组件只负责报玩家输入了什么。
//
// F03 打字题字符池(letterPool):不出输入框,画 answerLength 个空格 + 服务端给的候选字(每行 7 个);
// 点字填进第一个空格,点已填的格退回,可清空;交卷仍是 SUBMIT_QA {input: 按格序拼起来的字}。
// 与逐字猜词字母池同一份状态逻辑(utils/letter-pool.js);错答后已放的字保留(F03 §3.3 / F02),描红提示再改。

const reducedMotionBehavior = require('../../../../behaviors/reduced-motion.js');
const gkAnswer = require('../../utils/gk-answer.js');
const gkResult = require('../../utils/gk-result.js');
const mediaDenied = require('../../utils/media-denied.js');
const kitImg = require('../../utils/kit-img.js');   // r17-L21(c5 P2-1)
const cyToast = require('../../../../utils/toast.js');
const { stripOptionKey } = require('../../utils/playkit-questo.js');
const { stripLeadingHandMark } = require('../../utils/hand-mark.js');
function qaFeedback(text) { return stripLeadingHandMark(text); }
const letterPool = require('../../utils/letter-pool.js');

/* 冷却走共享的 utils/mistake-cooldown.js(原来这里有一份一模一样的拷贝);时长照原型随错次数涨 */
const { startCooldown, clearCooldown, escalatedSeconds } = require('../../utils/mistake-cooldown.js');
/* 类数组归一(与 pages/playkit/utils/kit-list.js 同一份;本组件在单测沙箱里只放行固定几个依赖,不能多 require) */
function toList(v) { if (Array.isArray(v)) return v; if (!v || typeof v !== 'object') return []; return Object.keys(v).filter((k) => /^\d+$/.test(k)).map(Number).sort((a, b) => a - b).map((k) => v[k]); }

const KEYS = ['A', 'B', 'C', 'D'];
/* 证据表(qa.table,2026-11-24 主人批准的原型):划掉的行按「本局 + 本站」记在模块里 ——
   组件重挂、页面隐藏再回来都还在;换一局 / 换一站就是另一份。只记行 id,不记对错。 */
const STRIKES = new Map();
const STRIKE_CAP = 40;
function strikeKey(sessionId, nodeId) { return JSON.stringify([String(sessionId || ''), String(nodeId || '')]); }
function loadStrikes(key) { return new Set(STRIKES.get(key) || []); }
function saveStrikes(key, set) {
  STRIKES.delete(key);
  if (set.size) STRIKES.set(key, Array.from(set));
  while (STRIKES.size > STRIKE_CAP) STRIKES.delete(STRIKES.keys().next().value);
}
/** 表只在单选选项题、且选项与表行 id 同序一一对应时才画;对不上就退回普通选项行(不画半截表)。 */
function tableSpec(table, options) {
  const t = table && typeof table === 'object' ? table : null;
  const columns = t && Array.isArray(t.columns) ? t.columns.map(c => String(c == null ? '' : c)) : [];
  const rows = t && Array.isArray(t.rows) ? t.rows : [];
  const opts = options || [];
  if (columns.length < 2 || rows.length < 2 || rows.length !== opts.length) return null;
  for (let i = 0; i < rows.length; i++) {
    if (!rows[i] || String(rows[i].id || '') !== String(opts[i].id || '')) return null;
  }
  return {
    columns,
    rows: rows.map(r => ({ id: String(r.id), cells: columns.map((_, c) => String((Array.isArray(r.cells) && r.cells[c] != null) ? r.cells[c] : '')) })),
  };
}
/* 反馈上面那行小字。原型只有这两个词 —— 「答错了」这种判决式说法在这一格里读着太重,
   而人还有下一次机会。 */
const HEAD_OK = '答对了';
const HEAD_NO = '再想想';
const HEAD_SHOT = '通过审核，照片收进证据卡';   // 原型 G:227(qaShot = photoCheck):不说「答对了」,说审核过了、收进证据卡
/* 打字题答错的兜底说法(与服务端通用错答同一句,句末不带句号)。服务端给了话就用服务端的 */
const RETRY_TEXT = '还不对，再看看题面';
/* 一进来题目占满一屏,一秒后选项才淡进来 */

/* 打字题的判定在服务端(AnswerNormalizer);客户端不再留一份本地比对,避免两边规则漂移。
   多答案分隔符与向量见 pages/publish/utils/answer-text.js、tests/unit/answer-text-vectors.test.js。 */

/** 次数封顶:选项题最多只能错「选项数 - 1」次。0 表示不限。 */
function cappedTries(maxTries, optionCount) {
  const n = maxTries > 0 ? maxTries : 0;
  if (!n || !(optionCount > 1)) return n;
  return Math.min(n, optionCount - 1);
}

/** 选项列表规整:数组原样;{0: …, 1: …} 这种类数组对象按下标排回数组;别的一律空 */
function optionRows(list) {
  if (Array.isArray(list)) return list;
  if (!list || typeof list !== 'object') return [];
  return Object.keys(list).filter((k) => /^\d+$/.test(k)).sort((a, b) => Number(a) - Number(b)).map((k) => list[k]);
}
const buildOptions = (list) => optionRows(list).map((o, i) => ({
  k: i, key: KEYS[i] || String(i + 1),
  // 服务端给的那一份 id 要带着走:判定按 id 认,下标在它那边没有意义
  id: o.id || '',
  t: stripOptionKey(o.t, KEYS[i]) || ('选项 ' + (KEYS[i] || i + 1)),
  // UG-02:选项图与替代文字(pickPlayKit 已滤掉不可显示的引用);加载失败时降级为纯文字
  img: kitImg.fit(o.img || '', 'half'), raw: o.img || '',   // r17-L21(c5 P2-1):选项图出半宽缩略图;出错先换回原图
  alt: o.alt || '',
  state: '',
}));

/* 听歌识曲的波形(2026-12-07 原型 music.js):17 根定高竖条,与音乐角同一组高度(不随机,重渲染不抖);
   已播比例点亮对应根数。进度 / 时长由页面写回,组件不持有音频。 */
/* 2026-12-07 原型 music.js musicPlayer:46 根条,高 = (22 + |sin(i·.5 + r·2)|·50 + r·28)% × 44px,r 是按标题播种的随机数;
   这里种子固定(题目音频的波形不表示真实响度,只要每次一样),高度换成 rpx(44px = 85rpx)。 */
const WAVE_BARS = (function () {
  let seed = 7;
  const r = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const out = [];
  for (let i = 0; i < 46; i++) { const pct = Math.min(100, 22 + Math.abs(Math.sin(i * 0.5 + r() * 2)) * 50 + r() * 28); out.push(Math.round(85 * pct / 100)); }
  return out;
}());
/** 真机 Q107c:波形条高度会重值,wx:key 不能用 *this;画面用带位次 k 的副本 */
const WAVE_ROWS = WAVE_BARS.map((h, k) => ({ k, h }));
function waveLit(position, duration, n) {
  if (!(duration > 0) || !(position > 0)) return 0;
  return Math.round(Math.min(1, position / duration) * n);
}
function mmss(sec) {
  const t = sec > 0 ? Math.floor(sec) : 0;
  const s = t % 60;
  return Math.floor(t / 60) + ':' + (s < 10 ? '0' + s : String(s));
}

/** 当前输入:打过字取 _typed(换站清空),否则 data.typed,w 时可退回已提交那句。写回 typed 的值都等于它,三者一致 */
const typedNow = (vm, w) => (vm._typed != null ? vm._typed : vm.data.typed || (w && vm._submittedText) || '');

Component({
  behaviors: [reducedMotionBehavior, gkAnswer],
  properties: {
    art: { type: String, value: '' },
    still: { type: Object, value: null },
    hintOn: { type: Boolean, value: false },   // 原型 hints.js:这一站有提示时选项下面一行「要个提示」
    audioPlaying: { type: Boolean, value: false, observer(v) { if (!!v !== this.data.playing) this.setData({ playing: !!v }); } },  // L02-045
    inline: { type: Boolean, value: false },   // 故事流里就地玩:过了之后往下走用故事流自己的「继续故事」,本屏不再出第二个「继续」
    show: { type: Boolean, value: false },
    mode: { type: String, value: 'type' },        // type | pick | shot
    acceptedInput: { type: String, value: '' },
    sessionId: { type: String, value: '' },      // Original runtime identity; never a client-generated business ID.
    nodeId: { type: String, value: '' },
    theme: { type: String, value: 'dark' },       // dark | light
    title: { type: String, value: '' },
    imageUrl: { type: String, value: '' },
    imageAlt: { type: String, value: '' },
    referenceUrl: { type: String, value: '' },   // CG-10-D-3:看不清时的资料图(内容配了才有)       // CG-ALL-13:题图读不出时的替代文字(服务端没给就用通用一句)
    audioUrl: { type: String, value: '' },
    // 2026-12-07 听歌识曲波形:页面音频的进度 / 时长(秒),由页面写在 playKit.kit.position / duration
    audioPosition: { type: Number, value: 0 },
    audioDuration: { type: Number, value: 0 },
    lead: { type: String, value: '' },
    /* 故事流里的选项题在真机上整列不出(lead 2026-12-10 P0):页面 kit.options 是 4 条,组件里却是空的。
       类型放宽到任意:真机按 Array 校验不过(类数组对象 / 代理)时会把值重置成默认 [],一条都不剩;进来后统一用 optionRows() 规整。 */
    options: { type: null, value: [] },
    letterPool: { type: Object, value: null },    // F03:{ chars, answerLength };只在打字题且服务端给了时才有
    shotLead: { type: String, value: '' },
    shotNote: { type: String, value: '' },
    limitSeconds: { type: Number, value: 0 },
    maxTries: { type: Number, value: 0 },
    reveal: { type: Boolean, value: false },      // 答错要不要亮出正确答案
    /* 服务端揭晓的那个选项 id。★ 它到齐了这一条链路才成立:
       服务端只在「商家开了答错亮答案 + 次数用完」时才给(见 AdvancedGameRuntimeServiceImpl
       的 submitQa),给了就意味着可以亮。此前 answerIndex 在这个文件里被读、
       却从来没有人写过 —— 恒 undefined,于是「亮出正确答案」一次也没亮过。 */
    answerText: { type: String, value: '' },
    answerId: { type: String, value: '' },
    /* 多选揭晓:服务端在同样的条件下给 answerIds(全部正确选项)。与 answerId 一样,给了才亮。 */
    answerIds: { type: null, value: [] },   /* type:null:页面按点路径更新 playKit.kit.* 时 Array 型属性会被重置成 [](#298 / #314 / 守卫 sweep-1211);读的地方都过 toList */
    /* 多选(R3):选项题勾多个再提交。老配置服务端不给这个字段,缺省 false = 单选,
       行为与以前一字不差。 */
    multi: { type: Boolean, value: false },
    judge: { type: Boolean, value: true },
    failureSeq: { type: Number, value: 0 },
    lastOptionId: { type: String, value: '' },
    lastOptionIds: { type: null, value: [] },   /* type:null:页面按点路径更新 playKit.kit.* 时 Array 型属性会被重置成 [](#298 / #314 / 守卫 sweep-1211);读的地方都过 toList */
    feedbackImages: { type: null, value: [] },   /* type:null:页面按点路径更新 playKit.kit.* 时 Array 型属性会被重置成 [](#298 / #314 / 守卫 sweep-1211);读的地方都过 toList */
    // 服务端已经判过几次(0 = 这一屏刚打开)。多选的回执条靠它区分「刚打开」与「判完了」
    attempts: { type: Number, value: 0 },
    passed: { type: Boolean, value: false },
    finished: { type: Boolean, value: false },
    /* 多选的判后反馈:所选项的 fb 用空格拼起来的那段文字(服务端 lastFeedback)。
       服务端不写 fb 时是空串,那时回执条只给整体结果。 */
    feedbackText: { type: String, value: '' },
    /* P-10 第三轮:作者在模板「结果反馈」里给这次结果写了话('PASS' / 'FAIL',服务端判完才给)。
       作者的话由结算判定屏(cy-play-verdict)摆出来;这一屏答错时只描红清空,不再叠自己的兜底句。 */
    authoredOutcome: { type: String, value: '' },
    /* 角色信任:选了的选项改了谁的信任,判完那一次由页面给「X会记住这件事」;没有为空串 */
    remember: { type: String, value: '' },
    /* 证据表(只在单选选项题):{ columns, rows[{id, cells}] } 与规则 [{k, t}] 都是题面;
       lastRule = 服务端判错时所选那一行违反的规则序号(从 1 起),0 = 没有。 */
    table: { type: Object, value: null },
    rules: { type: null, value: [] },   /* type:null:页面按点路径更新 playKit.kit.* 时 Array 型属性会被重置成 [](#298 / #314 / 守卫 sweep-1211);读的地方都过 toList */
    lastRule: { type: Number, value: 0 },
    mistakeCooldownSec: { type: Number, value: 0 },
    /* r17-L18(G2 #8):服务端说这次命中的是作者标的中间答案(不计次、不起冷却);keepGoingSeq 是本局累计命中次数 */
    keepGoing: { type: Boolean, value: false },
    keepGoingSeq: { type: Number, value: 0 },
  },
  data: {
    /* ⚠️ 派生数据必须换个键名。写回被 observer 监听的那个属性(options)
       会自己触发自己,死循环把运行时打挂 —— 截图跑到第 8 张 DevTools
       直接断连,就是这么来的,而且控制台一条错都没有。 */
    sameLead: false, sameHeading: false, confirmFallback: false,
    optionList: [],
    imgFailed: false,
    picGrid: false,
    typed: '',
    dock: '', dockBottom: null, dockEnded: false,
    typeWrong: false,
    playing: false,
    waveBars: WAVE_ROWS,
    litBars: 0,
    audioPos: '0:00',
    audioTotal: '',
    // 判对 750ms 后收成「只留答对的一行 + 一句话」(won,原型 gk-won)
    fbGone: false,
    won: false,
    hasRight: false,
    okAnswer: '',    // 原型 qaText「答对了：X」那一句里的 X
    // 判过的那一行从 .95 弹回(原型 markIn → .opt.popback):popIdx 行号,popPhase 'is-pop'(缩)→ 'is-back'(弹回)
    popIdx: -1,
    popPhase: '',
    // 2026-12-07 拍照打卡取景卡(原型 qaShot → photoCheck 的弹出取景):刚交上去的那张照片,换站清空
    shotPath: '',
    feedback: '',
    answerShown: '',
    shownFeedbackImages: [],
    submitted: false,
    fbHead: HEAD_NO,
    burning: false,
    triesCap: 0,
    ctaLabel: '提交',
    ctaDisabled: true,
    poolOn: false,
    poolCells: [],
    poolRows: [],
    poolCanClear: false,
    tableOn: false,
    tableCols: [],
    tableHead: [],   // 真机 Q107c:表头可能重名 / 空,画面用带位次 k 的副本(tableCols 仍是字符串,供判定与读屏行)
    feedbackShots: [],
    tableRows: [],
    ruleList: [],
    anyStruck: false,
    cooldownLeft: 0,
    kgOn: false,
  },
  observers: {
    'show, art, mode, title, lead, ctaLabel, inline'() {
      if (this._mounted) this._syncQuestion();
    },
    'show, art, inline, mode, poolOn, still': function () {
      if (this._mounted) this._syncDock();
    },
    /* 真机 Q107c:反馈图 URL 可能重复,画面用带位次 k 的副本 */
    shownFeedbackImages(v) { this.setData({ feedbackShots: (Array.isArray(v) ? v : []).map((u, k) => ({ k, u })) }); },
    /* 2026-12-07 原型 markIn:某一行刚被判成对 / 错 → 那一行从 .95 弹回;判对再让卡框亮一圈彩虹(错的那圈红由 nudge 出) */
    /* FEEDBACK 1210-A:这里原来有两个同名的 optionList 键,后一个(hasRight)把这一个整条盖掉 —— 弹回与故事流里判对那一下
       (触感 + 彩色波)从来没跑过。合成一个。挂上 / 换站后的第一张列表只记底(重进一个早就判过的站不重放,原型重进是结果视图)。 */
    optionList: function (list) {
      const hasRight = (list || []).some((o) => o && o.state === 'is-right');
      if (hasRight !== this.data.hasRight) this.setData({ hasRight });
      const sig = (list || []).map((o) => (o.state === 'is-right' ? 'r' : (o.state === 'is-wrong' ? 'w' : '-'))).join('');
      const prev = this._markSig;
      this._markSig = sig;
      if (prev == null) return;
      let at = -1;
      for (let i = 0; i < sig.length; i++) if (sig[i] !== '-' && prev[i] !== sig[i]) at = i;
      if (at < 0) return;
      if (sig[at] === 'r' && typeof this.selectComponent === 'function') { gkResult.judge(this, false); }
      if (!this.data.reducedMotion) this._popRow(at);
    },
    /* 判错那句留到玩家再动手(_onPick 等处收 fbGone);判对那句一直留着 */
    'feedback, attempts, passed': function (feedback, attempts, passed) {
      clearTimeout(this._fbT1); clearTimeout(this._fbT2);
      if (this.data.fbGone) this.setData({ fbGone: false });
      if (passed || !(attempts > 0) || !feedback) return;
      // 真机 1219 R6(洋楼怪谈 st2):判错那句排在卡底,一进来(重进已判错 / 冷却中)就压在屏底和右下圆钮下面;
      // 只有当场判错的那一下(台面 ring)才推过 —— 判错句一出现就让台面把卡底推进可见范围
      // 页面每回写一次 kit 这条都会再跑(同值也跑):同一句同一次只推一回,玩家往上翻故事时不被拽回来
      const sig = attempts + '|' + feedback;
      const stage = sig !== this._revealSig && this.selectComponent('#cy-play-stage');
      this._revealSig = sig;
      if (stage && typeof stage._revealSoon === 'function') stage._revealSoon();
    },
    /* 原型 gk-won:判对 750ms 后卡收起,只留答对的一行和一句话;重进时已答对就直接是收起的样子 */
    'passed, show': function (passed, show) {
      clearTimeout(this._wonT);
      if (!passed || !show) { if (this.data.won || this.data.okAnswer) this.setData({ won: false, okAnswer: '' }); return; }
      // 原型 qaText api.ok('答对了：' + v):文字题答对那一句带上答对的写法(客户端句子,服务端反馈照原样跟在下面)
      const okAnswer = this._wonAnswer();
      if (okAnswer !== this.data.okAnswer) this.setData({ okAnswer });
      // 原型 music:答对 p.stop() —— 题目音频跟着停
      if (this.data.playing) { this.setData({ playing: false }); this.triggerEvent('audio', { playing: false }); }
      // VERDICT 1210-6(lead b12):判对后不再收成一条 —— 题、选项(对的那项绿 + ✓)和结果一句都留着
    },
    'audioPosition, audioDuration': function (position, duration) {
      const lit = waveLit(position, duration, WAVE_BARS.length);
      // 原型 .mpl__time:左边已播、右边总长(没有时长时右边空着)
      const audioPos = mmss(position > 0 ? position : 0);
      const audioTotal = duration > 0 ? mmss(duration) : '';
      if (lit !== this.data.litBars || audioPos !== this.data.audioPos || audioTotal !== this.data.audioTotal) this.setData({ litBars: lit, audioPos, audioTotal });
    },
    imageUrl() { if (this.data.imgFailed) this.setData({ imgFailed: false }); },
    answerText(value) {
      const answerShown = qaFeedback(value);
      if (answerShown !== this.data.answerShown) this.setData({ answerShown });
    },
    acceptedInput(value) {
      if (value && this.data.mode === 'type' && this.data.passed) this.setData({ typed: value });
      if (value && this.data.poolOn && this.data.passed) this._syncQaPool();
    },
    /* P-10:故事流里的打字题,页面不调 settle(),判过只回流 attempts / feedbackText。
       次数涨了且仍没过 = 刚答错:保留输入并全选、描红、写一句(F02);首次挂载(_seenTypeAttempts 未定)不算。 */
    attempts: function (value) {
      const now = Number(value) || 0;
      const seen = this._seenTypeAttempts;
      this._seenTypeAttempts = now;
      if (seen == null || now <= seen) return;
      // 次数涨了还没过 = 刚答错(任何题型):台面淡红闪一下(2026-11-24 业主);故事流 / 整屏都走这条回流,不只 settle()
      if (!this.data.passed && typeof this.selectComponent === 'function') { gkResult.judge(this, true); }
      if (this.data.art && this.data.show && !this.data.passed && !this.data.keepGoing && this._submittedText) {
        const miss = { n: now, text: this._submittedText };
        this.setData({ misses: (this.data.misses || []).concat(miss).slice(-3) });
      }
      if (this.data.passed || this.data.finished) return;
      startCooldown(this, escalatedSeconds(this.data.mistakeCooldownSec, now));
      if (this.data.mode !== 'type') {
        if (this.data.submitted) this.setData({ submitted: false });
        return;
      }
      const kept = String(typedNow(this, true));
      this.setData({ submitted: false, typed: kept, typeWrong: true, ctaDisabled: !kept.trim(), fbHead: HEAD_NO, feedback: qaFeedback(this.data.feedbackText || (this.data.authoredOutcome === 'FAIL' ? '' : RETRY_TEXT)) });
      if (this.data.poolOn) this._paintQaPool();   // 字符池:已放的字不清,按钮按「填满没有」重新亮
    },
    /* r17-L18:中间答案标记变了就重排一次(单独一条观察器,不改上面那条的键 —— 测试与页面按键名取它) */
    keepGoing: function () {
      if (this._qaVisible) this._syncProps(this.data.show, this.data.options, this.data.mode, this.data.multi, this.data.passed, this.data.finished);
    },
    /* r17-L18(G2 #8):中间答案命中次数涨了 = 刚又命中一次。不描红、不震错、不起冷却,保留输入方便接着改(输入框不绑 selection-*,真机 1219 P0) */
    keepGoingSeq: function (value) {
      const now = Number(value) || 0;
      const seen = this._seenKeepGoing;
      this._seenKeepGoing = now;
      if (seen == null || now <= seen || this.data.passed || this.data.finished || this.data.mode !== 'type') return;
      clearCooldown(this);
      const kept = String(typedNow(this, true));
      this.setData({ submitted: false, typed: kept, typeWrong: false, ctaDisabled: !kept.trim(),
        kgOn: true, cooldownLeft: 0, feedback: qaFeedback(this.data.feedbackText || '') });
      if (this.data.poolOn) this._paintQaPool();
    },
    /* 证据表:选项状态 / 题面 / 判错规则一变就重画表(派生到 tableRows / ruleList,不写回被监听的键) */
    'optionList, table, rules, lastRule, passed, finished': function () { this._paintTable(); },
    /* 选项题收起只留「对的那一行」(hasRight):并进上面那一个 optionList 观察器(同名键只会留一个) */
    /* F03:服务端重读后候选字变了(提示去掉了干扰字)→ 对一遍已放的字 */
    letterPool: function () { if (this._qaVisible) this._syncQaPool(); },
    /* P-10 第四轮 rig 实测:作者的结果反馈(authoredOutcome)可能比 attempts 晚一拍落到组件上 ——
       先到的 attempts 已写了兜底句,这里补清;判定屏摆作者的话,题屏只留描红。 */
    authoredOutcome: function (value) {
      if (value !== 'FAIL' || this.data.mode !== 'type' || this.data.feedback !== RETRY_TEXT) return;
      this.setData({ feedback: '' });
    },
    failureSeq: function (value) {
      if (!value || this.data.finished || this.data.passed || (this.data.art && value === this._failure)) return;
      this._choosingMedia = false;
      this._multiDismiss = false;
      if (this.data.mode === 'pick') {
        // F04 网络失败:选中状态保留,主按钮变成「重试」
        const any = this.data.optionList.some(o => o.state === 'is-on');
        this.setData({ submitted: false, ctaDisabled: !any, ctaLabel: any ? '重试' : this.data.ctaLabel });
        return;
      }
      if (this.data.mode === 'shot') {
        this.setData({ submitted: false, ctaDisabled: false, ctaLabel: '拍一张' });
        return;
      }
      if (this.data.poolOn) {
        this.setData({ submitted: false, ctaLabel: '重试' });
        this._paintQaPool();
        return;
      }
      const hasText = !!String(typedNow(this)).trim();
      this.setData({ submitted: false, ctaDisabled: !hasText, ctaLabel: this.data.art ? '确认' : (hasText ? '重试' : '提交') });
    },
    'show, options, mode, multi, passed, finished, judge, lastOptionId, lastOptionIds, feedbackText, feedbackImages, sessionId, nodeId': function (show, options, mode, multi, passed, finished) {
      this._syncProps(show, options, mode, multi, passed, finished);
    },
  },
  lifetimes: {
    attached() {
      this._mounted = true;
      this._syncDock();
      if (this.renderer === 'skyline') this.setData({ _sky: true });
      const f = this.data.still;
      if (!f) return;
      const { gkLookClass, lookClassOfHost } = require('../../utils/gk-look-host.js');
      const skin = gkLookClass(lookClassOfHost(this)) || gkLookClass('look--' + f.look + ' look-palette--' + f.pal + (f.dice ? ' look-dice' : ''));
      this.setData({ skin, letters: f.rows.map((row, i) => KEYS[i] || String(i + 1)), stillHead: (f.columns || []).map((t, k) => ({ k, t })), stillRows: f.rows.map((row) => Object.assign({}, row, { cellRows: (row.cells || []).map((t, c) => ({ c, t })) })) });
    },
    /* 挂上之后再对一次:选项题打开着、组件里一条选项都没排出来、可属性里明明有 → 用属性重排一遍(重触发上面的观察器) */
    ready() {
      if (this.data.still) return;
      this._syncQuestion();
      const rows = optionRows(this.data.options);
      if (this.data.show && this.data.mode === 'pick' && rows.length && !(this.data.optionList || []).length) this._syncProps(true, rows, this.data.mode, this.data.multi, this.data.passed, this.data.finished);
    },
    detached() {
      this._mounted = false;
      if (this.data.still) return;
      clearCooldown(this);
      clearTimeout(this._fbT1); clearTimeout(this._fbT2); clearTimeout(this._wonT); clearTimeout(this._popT);
      this._qaDisposed = true; this._qaVisible = false; this._qaEpoch = (this._qaEpoch || 0) + 1;
    },
  },
  pageLifetimes: {
    resize(e) {
      if (this.data.dock) this._placeKeys(e?.size?.windowHeight);
    },
    hide() {
      if (this.data.dock) this.onKeyBlur();
      if (this.data.still) this.triggerEvent('close', { hidden: true });
    },
  },
  methods: {
    // 选项题没有 art。整屏台面不显示 shellHead，不能凭宿主传入的站名删题干。
    _syncQuestion() {
      const d = this.data;
      const host = this.selectOwnerComponent?.()?.data;
      const fallback = d.show && !d.art && !d.still && d.mode === 'pick' && host?.modern === true && !host.carol;
      const stage = fallback && d.inline && this.selectComponent?.('#cy-play-stage')?.data;
      const heading = stage?.card ? stage.cardLabel : '';
      const sameHeading = !!d.title && heading === d.title;
      const line = text => String(text || '').trim().replace(/\s+/g, ' ');
      const sameLead = fallback && !!d.lead && (line(d.title) === line(d.lead) || heading === d.lead);
      const confirmFallback = fallback && d.ctaLabel === '提交';
      if (sameLead !== d.sameLead || sameHeading !== d.sameHeading || confirmFallback !== d.confirmFallback) {
        this.setData({ sameLead, sameHeading, confirmFallback });
      }
    },
    // 整屏文字题的输入和确认同层，避开台面入场变换和 Skyline 的滚动裁切。
    _syncDock() {
      const d = this.data;
      const enabled = d.show && d.art && !d.inline && !d.still && d.mode === 'type' &&
        !d.poolOn && !this.selectOwnerComponent?.()?.data?.carol;
      if (!!d.dock === !!enabled) return;
      if (!enabled) {
        this.onKeyBlur();
        this.setData({ dock: '' });
        return;
      }
      const { gkLookClass, lookClassOfHost } = require('../../utils/gk-look-host.js');
      // 外观可能晚于 show 一拍，首个错答回执也要解除提交锁。
      this._seenTypeAttempts = Number(d.attempts) || 0;
      this._fullHeight = this._windowHeight();
      const look = gkLookClass(lookClassOfHost(this)) || gkLookClass('look--' + d.art.split(' ')[1]);
      this.setData({ dock: look || 'gk-look--stardust', dockEnded: false });
    },
    _windowHeight() {
      return typeof wx !== 'undefined' && wx.getWindowInfo ? wx.getWindowInfo().windowHeight : 0;
    },
    _placeKeys(win) {
      const h = win || this._windowHeight();
      this._fullHeight = Math.max(this._fullHeight || 0, h);
      // Android 若已缩窗，只补还被键盘盖住的高度。0 仍贴键盘，null 才恢复安全区。
      const resized = h ? this._fullHeight - h : 0;
      const dockBottom = this._keyHeight ? Math.max(0, this._keyHeight - resized) : null;
      if (dockBottom !== this.data.dockBottom) this.setData({ dockBottom });
    },
    onKeyStart() {
      if (this._mounted && this.data.dock) this._blurred = false;
    },
    onKeyFocus(e) {
      this.onKeyStart();
      if (!this._keyHeight && e.detail.height > 0) this.onKeys(e);
    },
    onKeys(e) {
      const d = this.data;
      if (!this._mounted || this._blurred || !d.dock || d.submitted || d.passed || d.finished || d.dockEnded) return;
      this._keyHeight = Math.max(0, Number(e.detail.height) || 0);
      this._placeKeys();
    },
    onKeyBlur() {
      this._blurred = true;
      this._keyHeight = 0;
      if (this._mounted && this.data.dockBottom != null) this.setData({ dockBottom: null });
    },
    onKeyConfirm(e) {
      if (!this._mounted || !this.data.dock || this.data.dockEnded || this.data.submitted) return;
      if (typeof e.detail.value === 'string') this.onInput(e);
      this.onCta();
    },
    closeFrame() { if (this.data.still) this.triggerEvent('close'); },
    /** 属性 → 选项列表 / 按钮 / 反馈(原来写在上面那条观察器里;挂上后的自检也走这里,不写回 options 属性) */
    _syncProps(show, options, mode, multi, passed, finished) {
      if (this.data.still) return;
      // 2026-12-07 won 收起要不要等 750ms:这一局里亲眼看着还没答对过 = 等;一打开就是答对的旧视图 = 直接收起
      if (show && !passed) this._qaSawUnpassed = true; else if (!show) this._qaSawUnpassed = false;
      if (this._qaDisposed) return;
      this._qaEpoch = (this._qaEpoch || 0) + 1;
      this._pendingEvidence = false;
      this._multiDismiss = false;
      this._choosingMedia = false;
      const identity = JSON.stringify([String(this.data.sessionId || ''), String(this.data.nodeId || '')]);
      const fresh = this._qaIdentity !== identity || this._qaVisible !== !!show;
      if (this.data.art && !fresh && this.data.submitted && !passed && !finished &&
          !this.data.keepGoing && this._sentAttempt === this.data.attempts) return;
      if (this.data.dock && (fresh || passed || finished)) this.onKeyBlur();
      if (this.data.dockEnded && (fresh || (this._qaStageEnded && !finished))) this.setData({ dockEnded: false });
      this._qaIdentity = identity;
      if (fresh && this.data.art) {
        this._seenTypeAttempts = Number(this.data.attempts) || 0;
        this.setData({ lettering: null, misses: [] });
      }
      if (fresh) { this._submittedText = ''; this._typed = null; }
      if (fresh && this.data.shotPath) this.setData({ shotPath: '' });
      if (fresh) this._markSig = null;   // 换站 / 重进:下一张列表只记底,不弹回、不震
      if (fresh) { this._strikeKey = strikeKey(this.data.sessionId, this.data.nodeId); this._strikes = loadStrikes(this._strikeKey); this._ruleOpen = -1; this._ruleClosed = -1; this._ruleHot = 0; this._lastHotRule = 0; }
      this._qaVisible = !!show;
      if (!show) return;
      const chosen = toList(this.data.lastOptionIds).length
        ? toList(this.data.lastOptionIds) : [this.data.lastOptionId];
      /* 正确答案标记与「你的选择」分开记:玩家选了什么来自 lastOptionId(s),
         哪些是对的只来自服务端揭晓的 answerId(s),判断关闭时两者都不会有。 */
      const answers = this.data.judge === false || !this.data.reveal ? []
        : (toList(this.data.answerIds).length ? toList(this.data.answerIds) : [this.data.answerId]).filter(Boolean);
      /* 2026-12-09 业主「答对 / 答错没有反馈」:回执一到这里整列重建,原来只有 finished 才标选中那条 ——
         没结束的答错一条不标、答对(未揭晓)标成 is-on → 收起规则把所有行都藏了,只剩一条空卡。
         照原型 markIn:交上去的那一条按服务端回执标 ✓ / ✗(服务端说对 = 交的那条就是对的,不泄答案);
         还没交的本地选中(is-on)与之前判错的(is-wrong)重建时保留,否则页面重赋 options 一次选中就没了。 */
      const prevState = {};
      if (!fresh) (this.data.optionList || []).forEach((o) => { if (o.state === 'is-on' || o.state === 'is-wrong') prevState[o.id] = o.state; });
      // r17-L18:中间答案只在打字题、还没过的时候亮;它不算作答,attempts 可能还是 0
      const kgOn = mode === 'type' && !!this.data.keepGoing && !passed && !finished;
      const judged = this.data.judge !== false && mode === 'pick';
      const justWrong = judged && !passed && !finished && Number(this.data.attempts) > 0;
      const opts = buildOptions(options).map(o => {
        const sent = chosen.includes(o.id);
        const isChosen = !!finished && sent;
        const isAnswer = (!!finished && answers.includes(o.id)) || (judged && !!passed && sent);
        const state = isAnswer ? 'is-right' : (isChosen ? (answers.length ? 'is-wrong' : 'is-on')
          : (justWrong && sent && !multi ? 'is-wrong' : (!passed && !finished ? (prevState[o.id] || '') : '')));
        return Object.assign(o, { chosen: isChosen, answer: isAnswer, state });
      });
      /* F04:单选(判不判对错都一样)先选、可以换,按「确认选择」才提交;多选仍是勾选 + 提交 */
      const confirmPick = mode === 'pick' && (this.data.judge === false || !multi);
      const isMultiPick = mode === 'pick' && !!multi && this.data.judge !== false;
      this.setData({
        optionList: opts,
        /* r2 b2-ug-02:有选项配图时改成图卡网格(图在上、字在下),纯文字题仍是细线行 */
        picGrid: mode === 'pick' && opts.some(o => !!o.img),
        /* P-10:打字题答错时服务端常不带反馈文案,原来整块反馈不渲染 = 玩家看不出判过了。
           没有文案就写一句固定的「不对」,输入框描红,下一次输入即清。 */
        typed: passed ? (this.data.acceptedInput || (!fresh && (this._submittedText || typedNow(this))) || '')
          : ((!fresh && typedNow(this, true)) || ''), feedback: qaFeedback((passed || finished)
          ? (this.data.feedbackText || '') : (kgOn ? (this.data.feedbackText || '') : (this.data.attempts > 0
          ? (this.data.feedbackText || (mode === 'type' && this.data.authoredOutcome !== 'FAIL' ? RETRY_TEXT : '')) : ''))),
        typeWrong: mode === 'type' && !passed && !finished && this.data.attempts > 0 && !kgOn,
        kgOn,
        shownFeedbackImages: (passed || finished || this.data.attempts > 0 || kgOn)
          ? toList(this.data.feedbackImages).slice() : [],
        submitted: false,
        fbHead: passed ? (mode === 'shot' ? HEAD_SHOT : HEAD_OK) : HEAD_NO, playing: false,
        burning: fresh ? false : !!this.data.burning,
        triesCap: this.data.judge === false || finished ? 0 : cappedTries(this.data.maxTries, opts.length),
        ctaLabel: passed ? '继续' : (confirmPick || (mode === 'type' && this.data.art) ? '确认' : (mode === 'shot' ? '拍一张' : '提交')),
        // 多选一进来一个都没勾,按钮就得是灰的 —— 亮着一颗按不动的按钮比灰着更糟
        ctaDisabled: !passed && (finished || (mode === 'type' && !String(typedNow(this, !fresh)).trim())
          || ((isMultiPick || confirmPick) && !opts.some((o) => o.state === 'is-on'))),   // 重建保留了本地选中就别把「确认」灰掉
      });
      this._syncQaPool(fresh);
      const stage = this.selectComponent('#cy-play-stage');
      // L02-043
      if (stage) {
        if (finished) { stage._stopAll(); this._qaStageEnded = true; }
        else if (fresh || this._qaStageEnded) { this._qaStageEnded = false; stage.begin(); }
      }
      /* 2026-11-21 主人「游戏要顺」:题、选项、按钮首帧一起出 —— 原来先藏 1 秒选项再淡入,
         叠上入场错峰,选项问答(路线里用得最多的玩法)实测近 3 秒才能点。 */
    },
    /** 原型 gameApi.ok 收起时的 gk-won__a:文字题 = 玩家答对的那个答案(服务端认可的写法优先);选项题那一行自己就是答案,不另写 */
    _wonAnswer() {
      if (this.data.mode !== 'type') return '';
      const cells = (this.data.poolOn && this.data.poolCells) || [];
      return String(this.data.acceptedInput || typedNow(this) || cells.map((c) => c.ch || '').join('') || '').trim();
    },
    /** 原型 .opt.popback:先缩到 .95(无过渡),下一拍带回弹曲线回到 1 */
    _popRow(i) {
      clearTimeout(this._popT);
      this.setData({ popIdx: i, popPhase: 'is-pop' });
      this._popT = setTimeout(() => {
        this.setData({ popPhase: 'is-back' });
        this._popT = setTimeout(() => this.setData({ popIdx: -1, popPhase: '' }), 600);
      }, 40);
    },
    /** 选项图读不出来:只撤这一张图,文字照旧 —— 不显示破图(UG-02)。 */
    onOptionImgError(e) {
      const i = Number(e.currentTarget.dataset.i);
      const o = this.data.optionList[i];
      if (!(o && o.img)) return;
      this.setData({ ['optionList[' + i + '].img']: kitImg.fallback(o.img, o.raw) });   // r17-L21:缩略图坏了先换原图,原图也坏才撤图
    },
    /** 证据表派生:行 = 表行 + 对应选项的状态 + 划没划;规则 = 题面 + 判错标红 + 展开。 */
    _paintTable() {
      const spec = this.data.mode === 'pick' && !this.data.multi ? tableSpec(this.data.table, optionRows(this.data.options)) : null;
      if (!spec) {
        if (this.data.tableOn) this.setData({ tableOn: false, tableCols: [], tableHead: [], tableRows: [], ruleList: [], anyStruck: false });
        return;
      }
      const strikes = this._strikes || new Set();
      const list = this.data.optionList || [];
      const done = !!(this.data.passed || this.data.finished);
      // 故事流判错只回流 lastOptionId:那一行标红,让玩家看得见哪行已经试过
      const wrongId = !done && Number(this.data.attempts) > 0 ? String(this.data.lastOptionId || '') : '';
      const rows = spec.rows.map((r, i) => {
        const o = list[i] || {};
        const struck = !done && strikes.has(r.id);
        const state = o.state || (wrongId && wrongId === r.id ? 'is-wrong' : '');
        return { k: i, id: r.id, cells: r.cells, cellRows: r.cells.map((t, c) => ({ c, t })), label: o.t || r.cells[0] || '', struck, state: struck && state === 'is-on' ? '' : state,
          line: r.cells.map((c, at) => spec.columns[at] + '：' + (c || '空')).join('，') };
      });
      const hot = done && this.data.passed ? 0 : (Number(this.data.lastRule) || this._ruleHot || 0);
      if (hot !== this._lastHotRule) {
        this._lastHotRule = hot;
        this._ruleClosed = -1;
      }
      const rules = toList(this.data.rules).map((r, i) => ({
        i, k: String((r && r.k) || ''), t: String((r && r.t) || ''), hot: hot === i + 1,
        open: this._ruleOpen === i || (hot === i + 1 && this._ruleClosed !== i),
      }));
      this.setData({ tableOn: true, tableCols: spec.columns, tableHead: spec.columns.map((t, k) => ({ k, t })), tableRows: rows, ruleList: rules, anyStruck: !done && rows.some(r => r.struck) });
    },
    /** 点行:划掉 / 恢复。划掉选中的那一行就取消选中(划掉的行不能选)。 */
    onStrike(e) {
      if (!this.data.tableOn || this.data.passed || this.data.finished || this.data.submitted) return;
      const row = this.data.tableRows[Number(e.currentTarget.dataset.i)];
      if (!row) return;
      const strikes = this._strikes || (this._strikes = new Set());
      if (strikes.has(row.id)) strikes.delete(row.id); else strikes.add(row.id);
      saveStrikes(this._strikeKey || strikeKey(this.data.sessionId, this.data.nodeId), strikes);
      const unpick = strikes.has(row.id) && (this.data.optionList[row.k] || {}).state === 'is-on';
      if (unpick) {
        this.setData({ optionList: this.data.optionList.map((o, at) => (at === row.k ? Object.assign({}, o, { state: '' }) : o)), ctaDisabled: true });
      } else this._paintTable();
    },
    onRestoreAll() {
      if (!this.data.tableOn || !this.data.anyStruck || this.data.passed || this.data.finished || this.data.submitted) return;
      this._strikes = new Set();
      saveStrikes(this._strikeKey || strikeKey(this.data.sessionId, this.data.nodeId), this._strikes);
      this._paintTable();
    },
    /** 点规则:展开 / 收起整句(窄屏上规则默认一行;违规标红规则自动展开,再点仍可收起)。 */
    onRule(e) {
      const i = Number(e.currentTarget.dataset.i);
      const cur = (this.data.ruleList[i] || {}).open;
      if (cur) { this._ruleOpen = -1; this._ruleClosed = i; }
      else { this._ruleOpen = i; this._ruleClosed = -1; }
      this._paintTable();
    },
    _qaContext() {
      // 只读的异步快照，不创建/写回 observer 监听的组件属性。
      return Object.freeze({ epoch: this._qaEpoch || 0,
        identity: JSON.stringify([String(this.data.sessionId || ''), String(this.data.nodeId || '')]) });
    },
    _isQaContextCurrent(context) {
      return !!context && !this._qaDisposed && this._qaVisible !== false
        && context.epoch === (this._qaEpoch || 0)
        && context.identity === JSON.stringify([String(this.data.sessionId || ''), String(this.data.nodeId || '')]);
    },
    /** 服务端给的那个 answerId 排在第几个。没给、或找不着就是 -1(那就什么都不亮)。 */
    _answerIndex() {
      const id = String(this.data.answerId || '');
      if (!id) return -1;
      const list = this.data.optionList || [];
      for (let i = 0; i < list.length; i++) if (String(list[i].id) === id) return i;
      return -1;
    },


    /** F03 字符池是否生效:打字题 + 服务端给了 chars 与 answerLength。 */
    _poolSpec() {
      const lp = this.data.letterPool;
      if (this.data.mode !== 'type' || !lp || !Array.isArray(lp.chars) || !lp.chars.length) return null;
      const slots = letterPool.blankSlots(lp.answerLength);
      const opts = lp.poolShuffle ? { shuffle: true, seed: String(this.data.sessionId || '') + ':' + String(this.data.nodeId || '') + ':' + String(this.data.title || '') } : null;
      return slots.length ? { slots, chars: lp.chars, opts } : null;
    },
    /** 字符池对一遍:换题(fresh)从空开始;通过后按服务端认可的输入摆好(只读);其余保留已放的字。 */
    _syncQaPool(fresh) {
      const spec = this._poolSpec();
      if (!spec) { this._qaPool = null; this._qaPoolSlots = null; if (this.data.poolOn) this.setData({ poolOn: false, poolCells: [], poolRows: [], poolCanClear: false }); return; }
      if (fresh) { this._qaPool = null; this._qaPoolSlots = null; }
      this._qaPool = letterPool.sync(this._qaPool, spec.slots, spec.chars, this._qaPoolSlots);
      this._qaPoolSlots = spec.slots;
      const accepted = this.data.passed ? Array.from(String(this.data.acceptedInput || this._submittedText || '')) : [];
      if (accepted.length === spec.slots.length && !letterPool.complete(this._qaPool, spec.slots)) {
        const locked = {};
        spec.slots.forEach((slot, at) => { locked[slot.i] = accepted[at]; });
        this._qaPool = { picks: {}, locked };
      }
      this._paintQaPool();
    },
    _paintQaPool() {
      const spec = this._poolSpec();
      if (!spec) return;
      const state = this._qaPool || letterPool.empty();
      // 1219 R6 BUG-18:洗牌种子带题目,题目晚一拍到时点字按新种子算,第 k 个就不是屏上那个字(点下面一行填进上面那个)。
      // 画过就钉住这一版顺序(字没变就不重洗),画和点都按它
      this._qaPoolShown = letterPool.keepOrder(this._qaPoolShown, letterPool.poolChars(spec.chars, spec.opts));
      const v = letterPool.view(state, spec.slots, this._qaPoolShown, null);
      const done = this.data.passed || this.data.finished;
      const next = done ? -1 : (v.cells.find((c) => !c.ch) || { i: -1 }).i;
      this.setData({
        poolOn: true,
        poolCells: v.cells.map((c) => Object.assign(c, { next: c.i === next })),
        poolRows: v.rows,
        poolCanClear: !done && v.filled > 0,
        ctaDisabled: !done && !(v.complete && !this.data.submitted),
      });
    },
    /** 点候选字:填进第一个空格。 */
    onPickPool(e) {
      if (!this.data.poolOn || this.data.passed || this.data.finished || this.data.submitted) return;
      const spec = this._poolSpec();
      if (!spec) return;
      const shown = this._qaPoolShown;
      const res = letterPool.fill(this._qaPool || letterPool.empty(), spec.slots, shown || spec.chars, Number(e.currentTarget.dataset.k), shown ? null : spec.opts);
      if (res.slot < 0) return;
      this._qaPool = res.state;
      this.setData({ typeWrong: false });
      this._paintQaPool();
    },
    /** 点已填的格:字退回候选区。 */
    onPoolSlot(e) {
      if (!this.data.poolOn || this.data.passed || this.data.finished || this.data.submitted) return;
      const state = this._qaPool || letterPool.empty();
      const next = letterPool.giveBack(state, Number(e.currentTarget.dataset.i));
      if (next === state) return;
      this._qaPool = next;
      this.setData({ typeWrong: false });
      this._paintQaPool();
    },
    onClearPool() {
      if (!this.data.poolOn || !this.data.poolCanClear || this.data.passed || this.data.finished || this.data.submitted) return;
      this._qaPool = letterPool.clear(this._qaPool || letterPool.empty());
      this.setData({ typeWrong: false });
      this._paintQaPool();
    },

    /* 真机 1219 P0(红米 Note 13 Pro+,爷爷的画 st7):每个按键都 setData 回写 value,安卓上输入框随之重渲染、键盘收起,
       拼音组合态也被打断。输入值只记在 _typed 不回推视图(原生框自己持有),只有按钮亮灭 / 描红 / 判错那句变了才 setData。 */
    onInput(e) {
      if (this.data.passed || this.data.finished || this.data.submitted) return;
      const typed = String(e.detail.value || '');
      this._typed = typed;
      if (this.data.art) this.setData({ lettering: Array.from(typed, (ch, i) => ({ ch, id: i + ':' + ch })) });
      const off = !typed.trim();
      const dropFb = !!this.data.feedback && !this.data.fbGone;   // 判错那句留到玩家再动手
      // P-10:下一次输入即清掉描红。只有按钮亮灭 / 描红 / 判错那句真要变时才 setData,平时按键不碰视图
      if (this.data.ctaDisabled !== off || this.data.typeWrong || dropFb) {
        this.setData({ ctaDisabled: off, typeWrong: false, fbGone: this.data.fbGone || dropFb });
      }
    },
    onHint() { this.triggerEvent('hint'); },
    onToggleAudio() {
      this.setData({ playing: !this.data.playing });
      this.triggerEvent('audio', { playing: this.data.playing });
    },
    /** 2026-12-07 听歌识曲拖动定位(原型 musicPlayer 的 seek):点波形上哪儿就跳到哪儿。
     *  音频归页面(pages/play 的 _seekPlayKitAudio),这里只算比例 0–1 交上去;没开始放(还不知道时长)不响应。 */
    onSeekWave(e) {
      const x = e && e.detail && Number(e.detail.x);
      if (!(this.data.audioDuration > 0) || !(x >= 0)) return;
      this.createSelectorQuery().select('.qa__wave').boundingClientRect((rect) => {
        if (!rect || !(rect.width > 0)) return;
        const ratio = Math.max(0, Math.min(1, (x - rect.left) / rect.width));
        const lit = Math.round(ratio * WAVE_BARS.length);
        if (lit !== this.data.litBars) this.setData({ litBars: lit });
        this.triggerEvent('seek', { ratio });
      }).exec();
    },

    onPick(e) {
      if (this.data.finished || this.data.passed || this.data.submitted) return;
      // 原型 hints.js:冷却中整列变灰点不动(.opts.cool);单选判错的那一条不能再选(.opt.no 不接点)
      if (this.data.cooldownLeft > 0) return;
      const i = Number(e.currentTarget.dataset.i);
      const picked = this.data.optionList[i];
      if (!picked) return;
      if (this.data.mode === 'pick' && !this.data.multi && this.data.judge !== false && picked.state === 'is-wrong') return;
      if (this.data.tableOn && this._strikes && this._strikes.has(picked.id)) {
        // 证据表 #974:直接点已划掉行的右侧单选圆圈时自动恢复该行并选中,不再静默忽略
        this._strikes.delete(picked.id);
        saveStrikes(this._strikeKey || strikeKey(this.data.sessionId, this.data.nodeId), this._strikes);
      }
      if (this.data.judge === false) {
        this.setData({
          optionList: this.data.optionList.map((o, at) => Object.assign({}, o, { state: at === i ? 'is-on' : '' })),
          ctaDisabled: false,
        });
        return;
      }
      /* F04 单选(判对错):点选项只是选中,可以随便换;按「确认选择」才提交。上一次答错标的红保留,
         让玩家看得见哪条已经试过。 */
      if (this.data.mode === 'pick' && !this.data.multi) {
        this.setData({
          optionList: this.data.optionList.map((o, at) => Object.assign({}, o, {
            state: at === i ? 'is-on' : (o.state === 'is-on' || o.state === 'is-dim' ? '' : o.state) })),
          ctaDisabled: false,
        });
        return;
      }
      /* 多选:点一下只是勾上/取消,提交走底部那颗按钮 —— 只报一个 id 会被服务端
         当成单选读,而多选要的是 optionIds 全集。
         ⚠️ 这一段必须在 ctaDisabled 早退之前:多选里那个标记只表示「一个都没勾」,
         不是「不许碰选项」—— 挡在前面的话,第一次点选项就被自己锁死了。 */
      if (this.data.mode === 'pick' && this.data.multi) {
        const clearing = !!this._multiDismiss;
        this._multiDismiss = false;
        const optionList = this.data.optionList.map((o, at) => {
          if (at === i) return Object.assign({}, o, { state: o.state === 'is-on' ? '' : 'is-on' });
          return clearing && o.state === 'is-wrong' ? Object.assign({}, o, { state: '' }) : o;
        });
        const any = optionList.some((o) => o.state === 'is-on');
        if (clearing) this.setData({ optionList, feedback: '', ctaLabel: '提交', ctaDisabled: !any });
        else this.setData({ optionList, ctaDisabled: !any });
        return;
      }
    },
    /** F04 单选确认:报最后选中的那一条,对错由服务端回 —— 正确答案不在客户端。 */
    _confirmSingle() {
      const i = this.data.optionList.findIndex(o => o.state === 'is-on');
      if (i < 0) return;
      const picked = this.data.optionList[i];
      /* l-kits 2026-11-10 图片选项(原型 gp-kit-embed):确认时这张上浮、其余变淡,等服务端判;
         这只是「我选了它」的即时反馈,不是对错 —— 对错由 settle() 按服务端回执重写。 */
      this.setData({
        submitted: true, ctaDisabled: true,
        optionList: this.data.picGrid
          ? this.data.optionList.map((o, at) => Object.assign({}, o, { state: at === i ? 'is-on' : 'is-dim' }))
          : this.data.optionList,
      });
      this.triggerEvent('submit', { mode: 'pick', index: i, optionId: picked.id || '' });
    },
    /** 多选的提交:报勾中的全部 id。一个都没勾时按钮是灰的,这里再兜一道。 */
    _submitPick() {
      if (this.data.finished || this.data.passed || this.data.submitted) return;
      const ids = this.data.optionList.filter((o) => o.state === 'is-on').map((o) => o.id);
      if (!ids.length) return;
      this.setData({ submitted: true, ctaDisabled: true });
      this.triggerEvent('submit', { mode: 'pick', optionIds: ids });
    },
    onSubmitText() { this.onCta(); },
    onCta() {
      if ((this.data.dock && this.data.dockEnded) || this.data.ctaDisabled || (this.data.art && (!this.data.show || this.data.passed || this.data.finished))) return;
      if (this._pendingEvidence || this.data.passed) { this.triggerEvent('continue'); return; }
      if (this.data.finished || this.data.submitted) return;
      // 多选答错后点「重新选择」只清除错误态并回到待选,绝不重复提交错答案
      if (this._multiDismiss) {
        this._multiDismiss = false;
        this.setData({
          optionList: this.data.optionList.map((o) => (o.state === 'is-wrong' ? Object.assign({}, o, { state: '' }) : o)),
          feedback: '',
          ctaLabel: '提交',
          ctaDisabled: true,
        });
        return;
      }
      if (this.data.mode === 'shot') {
        // 整屏底栏(原型 pv__bar):中间快门只开相机,左边「从相册选」只开相册;内嵌没有底栏,照旧两样都给
        this._chooseShot(this.data.inline ? ['camera', 'album'] : ['camera']);
        return;
      }
      // 单选与多选都由按钮提交(F04:单选先选可换,确认才算)
      if (this.data.cooldownLeft > 0) return;
      if (this.data.mode === 'pick') {
        if (this.data.judge === false) {
          const index = this.data.optionList.findIndex(o => o.state === 'is-on');
          if (index < 0) return;
          this.setData({ submitted: true, ctaDisabled: true });
          this.triggerEvent('submit', { mode: 'pick', index, optionId: this.data.optionList[index].id });
        } else if (this.data.multi) this._submitPick();
        else this._confirmSingle();
        return;
      }
      if (this.data.poolOn) {
        const spec = this._poolSpec();
        const input = spec ? letterPool.joined(this._qaPool || letterPool.empty(), spec.slots) : '';
        if (!input) return;
        this._submittedText = input;
        this.setData({ submitted: true, ctaDisabled: true });
        this.triggerEvent('submit', { mode: 'type', input });
        return;
      }
      const text = typedNow(this);
      if (!String(text).trim()) return;
      this._failure = this.data.failureSeq;
      this._sentAttempt = this.data.attempts;
      this._submittedText = text;
      if (this.data.dock) this.onKeyBlur();
      if (typeof wx !== 'undefined' && typeof wx.hideKeyboard === 'function') wx.hideKeyboard({ fail() {} });   // 收起键盘,判定那句不被盖住
      this.setData({ submitted: true, ctaDisabled: true });
      this.triggerEvent('submit', { mode: 'type', input: text });
    },
    /** 底栏「从相册选」:与快门同一条提交链,只是选图来源不同 */
    onShotAlbum() {
      if (this.data.mode !== 'shot' || this.data.ctaDisabled || this.data.finished || this.data.passed || this.data.submitted) return;
      if (this.data.cooldownLeft > 0) return;
      this._chooseShot(['album']);
    },
    _chooseShot(sources) {
      if (this._choosingMedia) return;
      const context = this._qaContext();
      if (!this._isQaContextCurrent(context)) return;
      this._choosingMedia = true;
      /* 拍照:交上来的是**图片地址**,不是「我拍过了」。判不了照片内容,
         但得留痕 —— 商家事后想看玩家到底交了什么,这是唯一的证据。 */
      wx.chooseMedia({
        count: 1, mediaType: ['image'], sourceType: sources, sizeType: ['compressed'],
        success: (res) => {
          this._choosingMedia = false;
          if (!this._isQaContextCurrent(context)) return;
          const file = (res && res.tempFiles && res.tempFiles[0]) || {};
          const path = file.tempFilePath || '';
          if (!path) { cyToast('没拿到照片'); return; }
          this.setData({ submitted: true, ctaLabel: '上传中…', shotPath: path });
          // 带上真实 size:页面交给共享上传入口按生产 10MB 预检(超限不发网络、给可操作提示)。
          // 拿不到 size 时按未知处理(size undefined),仍由服务端拦截,不伪造。
          this.triggerEvent('shoot', { tempFilePath: path, size: file.size });
        },
        fail: (err) => { this._choosingMedia = false; if (this._isQaContextCurrent(context)) mediaDenied.guideIfDenied(err); },
      });
    },

    /** 页面拿到服务端判定后回调这里。组件不自己判对错。 */
    settle(ok, detail) {
      const d = detail || {};
      const stage = this.selectComponent('#cy-play-stage');
      const multi = this.data.mode === 'pick' && !!this.data.multi;
      // 答案已由服务端判对但照片尚未通过：只显示答案事实，不能触发通关或发奖。
      this._pendingEvidence = !!(ok && d.pendingEvidence && this.data.mode === 'pick');
      if (this._pendingEvidence) {
        this.setData({
          optionList: this.data.optionList.map((o, i) => Object.assign({}, o, { state: i === d.index ? 'is-right' : 'is-dim' })),
          feedback: qaFeedback(d.feedback || ''), fbHead: HEAD_OK, ctaLabel: '重拍', ctaDisabled: false,
        });
        return;
      }
      if (ok) {
        clearCooldown(this);
        if (this.data.cooldownLeft) this.setData({ cooldownLeft: 0 });
        if (this.data.mode === 'pick') {
          this.setData({
            // 多选按「勾没勾」标,不按下标 —— 勾的顺序与服务端选项顺序不是一回事
            optionList: this.data.optionList.map((o, i) => Object.assign({}, o, multi
              ? (o.state === 'is-on' ? { state: 'is-right' } : { state: 'is-dim' })
              : { state: i === d.index ? 'is-right' : 'is-dim' })),
          });
        }
        this.setData({
          feedback: qaFeedback(d.feedback || ''), fbHead: this.data.mode === 'shot' ? HEAD_SHOT : HEAD_OK,
          ctaLabel: '继续', ctaDisabled: true,
        });
        gkResult.judge(this, false);   // 原型 api.ok:触感 [15,40,25] 一次 + 彩色抖点波(选项题已由记号那一下带过,这里去重)
        if (stage) stage.win(qaFeedback(d.feedback || ''));
        return;
      }
      // 证据表:判错时服务端给的规则序号先标红并自动展开(故事流里由 lastRule 属性回流,这里接 settle 调用方带来的)
      if (d.lastRule != null) { this._ruleHot = Number(d.lastRule) || 0; this._ruleClosed = -1; }
      const exhausted = stage ? stage.miss() : true;
      gkResult.judge(this, true);   // 答错台面淡红闪一下(2026-11-24 起不再抖)
      if (!exhausted) startCooldown(this, escalatedSeconds(this.data.mistakeCooldownSec, (Number(this.data.attempts) || 0) + 1));
      const pick = this.data.mode === 'pick';
      this._multiDismiss = !!(pick && multi && !exhausted);
      /* 答错要不要亮出正确答案由商家决定 —— 亮出来这题就没有第二次了。
         亮的方式是把那一条标成对的,不是另起一行写「正确答案:X」:
         那行字会盖过刚才的反馈,人先看到的是判决,不是解释。 */
      const answerIndex = this._answerIndex();
      const reveal = this.data.judge !== false && pick && this.data.reveal && (multi ? d.answerIds != null : answerIndex >= 0);
      const revealNow = (exhausted || this.data.finished || this.data.passed) && reveal;
      const kept = this.data.mode === 'type' ? String(typedNow(this)) : '';
      // 字段写死成字面量,不拼 patch:动态 setData 门禁核不出写了哪些顶层字段
      this.setData({
        // F02 答错保留输入:玩家直接改,不用重打(全选的 selection 绑定已随 c5b333d02 打字不收键盘拿掉)
        typed: kept,
        submitted: false,
        typeWrong: this.data.mode === 'type',
        feedback: qaFeedback(d.feedback || (this.data.mode === 'type' ? RETRY_TEXT : '')),
        fbHead: HEAD_NO,
        optionList: pick ? this.data.optionList.map((o, i) => {
          if (multi) {
            if (o.state === 'is-on') return Object.assign({}, o, { state: 'is-wrong' });
            if (revealNow && toList(d.answerIds).indexOf(o.id) >= 0) return Object.assign({}, o, { state: 'is-right' });
            return o;
          }
          if (i === d.index) return Object.assign({}, o, { state: 'is-wrong' });
          if (revealNow && i === answerIndex) return Object.assign({}, o, { state: 'is-right' });
          // 图片选项点选时变淡的其余几张在判错后回到原样,还能再选(原型答错 2.4s 后复位,这里随回执即复位)
          return o.state === 'is-dim' ? Object.assign({}, o, { state: '' }) : o;
        }) : this.data.optionList,
        ctaLabel: pick ? (multi ? (exhausted ? '提交' : '重新选择') : '确认') : (exhausted ? this.data.ctaLabel : (this.data.art ? '确认' : '提交')),
        // 单选答错后要先另选一条才能再确认;多选未用尽点「重新选择」清除错误态不重提;打字题保留了输入,可以直接改了再交
        ctaDisabled: exhausted || (pick && !multi) || (this.data.mode === 'type' && !kept.trim()),
      });
      if (this.data.poolOn && !exhausted) this._paintQaPool();   // 字符池:已放的字保留,填满就能直接再交
      if (exhausted && stage) stage.fail(false);
    },

    /** CG-ALL-13:题图读不出来不留破图,换成替代文字 + 重试(重挂 image 再取一次)。 */
    onOpenReference() {
      const url = this.data.referenceUrl;
      if (!url) return;
      wx.previewImage({ current: url, urls: [url] });
      this.triggerEvent('reference');
    },
    onQuestionImgError() { this.setData({ imgFailed: true }); },
    onRetryQuestionImg() { this.setData({ imgFailed: false }); },
    onPreviewQuestion() {
      const current = this.data.imageUrl;
      if (current) wx.previewImage({ current, urls: [current] });
    },
    onPreviewFeedback(e) {
      const urls = this.data.shownFeedbackImages;
      const current = urls[Number(e.currentTarget.dataset.i)];
      if (current) wx.previewImage({ current, urls });
    },

    onVerdict(e) {
      if (this.data.dock) {
        this.onKeyBlur();
        this.setData({ dockEnded: true });
      }
      this.triggerEvent('verdict', e.detail);
    },
    /* 时间到:屏上这几块先烧掉,判定屏由 stage 在烧完之后自己弹 */
    onBurn() { this.setData({ burning: true }); },
    onClose() { this.triggerEvent('close'); },
  },
});
