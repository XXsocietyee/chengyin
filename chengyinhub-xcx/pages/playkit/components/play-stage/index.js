// cy-play-stage · 玩法整屏台面(原型真源:模板编辑页 v2 · playkit)
//
// 这一层管的是**每个玩法都一样的那部分**:限时条、还能错几次、开跑前的 3-2-1、
// 传感器校准、判定屏。十九个玩法各写一份的话,玩家会以为自己在玩不同的产品。
//
// 铁律都在这儿,不在各玩法里:
//   · 限时条用 setInterval 对时,**截止时刻另用 setTimeout 钉死** ——
//     只靠逐帧刷新的话,切后台就永远不会超时,等于开了个作弊口子;
//   · 3-2-1 只在开了限时的玩法出现(变色就点没有限时开关,天然不数);
//   · 一局有了结果就 markDone,之后倒计时到点不再追上来判失败 ——
//     不然答对的人等两秒会莫名其妙变成失败。

const reducedMotionBehavior = require('../../../../behaviors/reduced-motion.js');
const motion = require('../../../../utils/motion.js');
const judgeHaptic = require('../../utils/judge-haptic.js');
const kitKind = require('../../utils/kit-kind.js');
const ditherWave = require('../../utils/dither-wave.js');
const { ms, noAnim } = require('../../utils/motion-scale.js');

/** 剩余 / 总时长 → 条还剩多长。总时长缺失时画满,不能读成「已超时」。 */
function limitPercent(leftSeconds, totalSeconds) {
  if (!(totalSeconds > 0)) return 100;
  const left = leftSeconds > 0 ? leftSeconds : 0;
  return Math.max(0, Math.min(100, Math.round((left / totalSeconds) * 100)));
}

/** 玩法外壳抬头:沿组件宿主往上找玩家页 cy-playkit 给的 shellHead(台面 → 某个 playkit-* → cy-playkit,最多看三层)。
 *  编辑页试玩、故事流内嵌、分支弹窗的宿主都不带 shellHead ⇒ null,台面照旧。 */
function shellHeadOf(comp) {
  let owner = comp;
  for (let i = 0; i < 3; i++) {
    owner = owner && typeof owner.selectOwnerComponent === 'function' ? owner.selectOwnerComponent() : null;
    if (!owner || !owner.data) return null;
    const { shellHead: head, kit, inline, carol } = owner.data;
    if (!head || typeof head !== 'object' || !(head.station || head.chapter || head.lead)) continue;
    // 即便先挂载题面、后收到新版标记，也不让站名或引子把同一题再写一遍。
    if (!inline && !carol && kit?.title && ['hangman', 'estimate', 'hidden', 'mixer'].includes(kit.type)) {
      const text = value => String(value || '').replace(/\s+/g, '');
      if ([head.station, head.chapter, head.lead].some(line => text(line) === text(kit.title))) return null;
    }
    return head;
  }
  return null;
}

/** 种类角标(2026-12-07 原型 gameskin.js):沿宿主往上找 cy-playkit 的 kit,认出是哪一类玩法。找不到 ⇒ '' 不画角标。 */
function kindOfHost(comp) {
  let owner = comp;
  for (let i = 0; i < 3; i++) {
    owner = owner && typeof owner.selectOwnerComponent === 'function' ? owner.selectOwnerComponent() : null;
    if (!owner || !owner.data) return '';
    const kit = owner.data.kit;
    if (kit && typeof kit === 'object' && kit.type) return kitKind.kindOf(kit);
  }
  return '';
}

/* ---------- 玩法卡框(2026-12-07 原型 games.js inlineShell + gameskin.css,kitsA 车道) ----------
 * 原型里嵌在故事流里的玩法是一张卡:眉标写玩法名、右上角种类角标、卡面颜色按外观 × 配色。
 * 先只给问答 / 推理九种(本车道);其余玩法的内嵌布局各有自己的定高 / 绝对定位,由各自车道把 type 加进 CARD_TYPES 再开。 */
const CARD_TYPES = { qa: true, hangman: true, branch: true, sort: true, match: true, classify: true, barter: true };
/* 2026-12-08 kitsB(挑战 / 决定 / 营销):原型里这些也是内嵌的一张 .gk--inline 卡(games.js modeOf === 'inline')。
 * 它们各自画了眉标(xx__k),所以不进 KIT_LABEL(台面不再写一遍),只要卡框 + 右上角种类角标 + 判定圈。
 * 整屏那四个(弹球 / 变色就点 / 倒计时 / 精准停表,原型 KIT_FULL)不在这里;拍照审核是盖在故事上的取景卡(原型 .pvpop),也不在。 */
['quiethold', 'compass', 'shout', 'typein', 'journeycheck', 'coinflip', 'diceroll', 'scan', 'steps'].forEach((t) => { CARD_TYPES[t] = true; });
/* 原型 KIT_LABEL(games.js);问答按模式分三种:选项 / 文字 / 听歌识曲(有题目音频),拍照模式是拍照打卡 */
const KIT_LABEL = { hangman: '逐字猜词', branch: '分支剧情', sort: '排序', match: '连线', classify: '分类', barter: '以物换物' };
/* r17-L19 答案来源(c3 评审:题要不要在现场看,得事先告诉玩家):服务端字面量 → 眉标后缀 */
const SOURCE_LABEL = { onsite: '现场观察', knowledge: '知识题', story: '线索推理' };
function sourceLabel(kit) { return (kit && SOURCE_LABEL[kit.answerSource]) || ''; }
function kitLabel(kit) {
  const base = kitBaseLabel(kit);
  const src = sourceLabel(kit);
  return base && src ? base + ' · ' + src : base;
}
function kitBaseLabel(kit) {
  if (!kit || !kit.type) return '';
  if (kit.type === 'qa') {
    const mode = String(kit.mode || '').toLowerCase();
    if (mode === 'shot') return '拍照打卡';
    if (mode === 'type') return '文字问答';
    return kit.audioUrl ? '听歌识曲' : '选项问答';
  }
  return KIT_LABEL[kit.type] || '';
}
/* 整屏四个(原型 KIT_FULL)的顶栏标题 = 玩法名(原型 fullShell 的 .tophd__t = KIT_LABEL[key]),右上角种类角标(.gk__ic) */
const FULL_LABEL = { reaction: '变色就点', ballshake: '弹球', countdown: '倒计时', stopwatch: '精准停表' };
/** 玩家页根上的 lookClass(look--stardust … look-palette--blue)→ 台面上的 gk-look--* gk-pal--*(gk-looks.wxss 认) */
function gkLookClass(lookClass) {
  const s = ' ' + String(lookClass || '') + ' ';
  const look = /\slook--([a-z]+)\s/.exec(s);
  if (!look) return '';
  const pal = /\slook-palette--([a-z]+)\s/.exec(s);
  return 'gk-look--' + look[1] + ' gk-pal--' + (pal ? pal[1] : 'default') + (/\slook-dice\s/.test(s) ? ' gk-dice' : '');
}
/** 沿宿主往上:第一层是玩法组件(inline 属性),再往上找 cy-playkit 的 kit 与玩家页的 lookClass(最多五层) */
const FULL_GAMES = [
  'countdown', 'reaction', 'stopwatch', 'random', 'coinflip', 'diceroll', 'predict', 'ballshake',
  'quiethold', 'bingo', 'dailysign', 'blindtaste', 'steps', 'walk', 'compass', 'shout',
  'journeycheck', 'typein', 'scan', 'profile', 'note', 'photocheck', 'objectcard', 'album',
];

function cardOfHost(comp) {
  let owner = comp, inline = null, kit = null, lookClass = '', world = '', modern = false, carol = false;
  for (let i = 0; i < 5; i++) {
    owner = owner && typeof owner.selectOwnerComponent === 'function' ? owner.selectOwnerComponent() : null;
    if (!owner || !owner.data) break;
    if (inline === null && typeof owner.data.inline === 'boolean') inline = owner.data.inline;
    modern = modern || owner.data.modern === true;
    carol = carol || !!owner.data.carol;
    if (!kit && owner.data.kit && typeof owner.data.kit === 'object' && owner.data.kit.type) kit = owner.data.kit;
    if (typeof owner.data.lookClass === 'string') {
      lookClass = owner.data.lookClass;
      /* 2026-12-08 kitsB:玩家页把外观世界的静帧烘成了 worldBg(play-look.js _protoWorldFrame);整屏玩法盖住故事时由台面自己把它垫在后面 */
      if (owner.data.lookWorld && typeof owner.data.worldBg === 'string') world = owner.data.worldBg;
      break;
    }
  }
  /* kitsB r4:拍照打卡(qa 拍照档)与拍照审核一样是原型的取景卡 .pvpop,不套 .gk--inline 卡框 */
  const card = !!(inline && kit && CARD_TYPES[kit.type]) && !(kit.type === 'qa' && String(kit.mode || '').toLowerCase() === 'shot');
  const story = modern && !carol;
  const screen = story && !inline && !comp._pkHost?.data.inline && (!comp.data.cardInline || kit?.type === 'dailysign');
  const type = kit?.mode === 'd20' ? 'journeycheck' :
    kit?.type === 'photocheck' && kit.mode === 'CARD' ? 'objectcard' : kit?.type || comp.data.cardType;
  const game = screen && FULL_GAMES.includes(type) ? type : '';
  return { story, screen, game, card, src: sourceLabel(kit), label: card ? kitLabel(kit) : '', kind: card ? kitKind.kindOf(kit) : '', look: gkLookClass(lookClass), inline: inline === true, world, full: inline !== true && kit ? (FULL_LABEL[kit.type] || '') : '', fullKind: inline !== true && kit && FULL_LABEL[kit.type] ? kitKind.kindOf(kit) : '' };
}

/** 设备像素比:画布按它出像素,点不糊(原型 dither.js 用 1,网页里 CSS 像素就是画布像素) */
function pixelRatio(story) {
  try {
    const info = typeof wx.getWindowInfo === 'function' ? wx.getWindowInfo() : wx.getSystemInfoSync();
    const r = Number(info && info.pixelRatio);
    return r > 0 ? Math.min(r, story ? 2 : 3) : 1;
  } catch (e) { return 1; }
}

/** 卡底要往上推多少(px):卡底 + 16px 留白超出滚动区底边的那一截;在可见范围里 = 0。纯函数,供单测 */
const REVEAL_GAP = 16;
/* 真机 1219 R2(K-R2-3):故事流底边有 135rpx 渐隐,右下角还压着圆形听故事钮 —— 只让 16px 的话判错那句正好落在渐隐里,像在一屏之外。
   让出 160rpx(与 cy-playkit .pk-tail 同值)再加 16px。 */
const REVEAL_TAIL_RPX = 160;
function revealDelta(card, view, gap) {
  if (!card || !view) return 0;
  const bottom = Number(card.bottom), viewBottom = Number(view.bottom);
  if (!(bottom > 0) || !(viewBottom > 0)) return 0;
  return Math.max(0, Math.round(bottom + (gap > 0 ? gap : REVEAL_GAP) - viewBottom));
}
function revealGap() {
  let w = 375;
  try { const info = typeof wx.getWindowInfo === 'function' ? wx.getWindowInfo() : wx.getSystemInfoSync(); if (info && info.windowWidth > 0) w = info.windowWidth; } catch (e) { /* 按 375 宽 */ }
  return REVEAL_GAP + Math.round(REVEAL_TAIL_RPX * w / 750);
}

const RCPT_CHECK_MS = 160;
const RCPT_FADE_MS = 2200;
const RCPT_DROP_MS = 2700;
const OUTCOME_HOLD_MS = 1100;
/** 所在的分发器 cy-playkit */
function dispatcherOf(comp) {
  let owner = comp;
  for (let i = 0; i < 3; i++) {
    owner = owner && typeof owner.selectOwnerComponent === 'function' ? owner.selectOwnerComponent() : null;
    if (!owner) return null;
    if (typeof owner._emit === 'function' && typeof owner._kitTypes === 'function') return owner;
  }
  return null;
}

/* 烧穿那一下的时长,与 WXSS 里 burnaway 同值;两边错开会出现「烧完了还停在黑屏上」 */
const BURN_MS = 1500;
// 判定圈升到峰值的时长(原型 .dring 关键帧 30% 处):对 1.9s × .3,错 .7s × .3。退的时长写在 gk-frame.wxss
const RING_UP_OK = 570;
const RING_UP_BAD = 210;

/** 共享结果卡纯函数:从 outcomeRules.pass/fail + couponIssued + medal(仅前三名)算出展示数据;全空返回 null。 */
function buildOutcomeCard(input) {
  const src = input && typeof input === 'object' ? input : {};
  const kind = src.verdict === 'win' ? 'pass' : (src.verdict === 'fail' ? 'fail' : '');
  const rules = src.outcomeRules && typeof src.outcomeRules === 'object' ? src.outcomeRules : null;
  const branch = kind && rules && rules[kind] && typeof rules[kind] === 'object' ? rules[kind] : null;
  const reply = branch && typeof branch.reply === 'string' ? branch.reply.trim() : '';
  const images = branch && Array.isArray(branch.images)
    ? branch.images.filter((u) => typeof u === 'string' && u.trim()).slice(0, 3).map((url, k) => ({ k, url: url.trim() }))
    : [];
  const hasCoupon = kind === 'pass' && src.couponIssued === true;
  const couponText = hasCoupon ? '已放进卡包' : '';
  let medals = [];
  if (kind === 'pass' && src.medal) {
    const rawList = Array.isArray(src.medal) ? src.medal : [src.medal];
    medals = rawList.filter((m) => {
      if (!m || typeof m !== 'object') return false;
      return /^[123]$/.test(String(m.rank)) && (typeof m.rank === 'string' || typeof m.rank === 'number')
        && [m.name, m.img].some((v) => typeof v === 'string' && v.trim());
    }).slice(0, 3).map((m) => ({
      rank: Number(m.rank),
      name: typeof m.name === 'string' ? m.name.trim() : '',
      img: typeof m.img === 'string' ? m.img.trim() : '',
    }));
  }
  if (!reply && !images.length && !hasCoupon && !medals.length) return null;
  return { kind, reply, images, hasImages: images.length > 0, multi: images.length > 1, couponIssued: hasCoupon, couponText, medals, hasMedals: medals.length > 0 };
}

// 故事流卡、分支结局和颂歌沿用原呈现。直挂的旅程检定没有分发器。
function resultHost(stage) {
  if ((stage.data.cardInline && stage.data.game !== 'dailysign') || stage.data.verdictNeutral) return null;
  const journey = stage.data.cardType === 'journeycheck';
  let owner = stage, page, check = journey, receipt, rules, award;
  for (let i = 0; i < 5; i++) {
    owner = owner.selectOwnerComponent && owner.selectOwnerComponent();
    if (!owner || !owner.data) break;
    const d = owner.data;
    if (d.carol || d.inline || d.gkInl) return null;
    if (d.dice && typeof d.dice === 'object') page = owner;
    if (journey && i === 0) receipt = d.receipt;
    if (journey && d.journeyCheck && d.journeyCheck.show && !stage._pkHost) {
      const current = d.journeyCheck;
      rules = current.outcomeRules;
      // R5 的掷骰和结算分两次回包，与宿主同样按本局和本次检定匹配。
      const view = current.r5 && owner._r5CheckView;
      if (view && view.sessionId === current.sessionId && view.nodeId === current.nodeId && view.check) {
        rules = view.check.outcomeRules || view.outcomeRules || view.config?.outcomeRules;
        const bag = owner._themeView || {}, settled = bag.lastOutcome || bag.settlement;
        if (settled && settled.settled === true && settled.status === 'SETTLED' && view.check.attemptId &&
            String(settled.attemptId || settled.receiptId) === String(view.check.attemptId) &&
            settled.outcome === (stage.data.verdict === 'win' ? 'PASS' : 'FAIL')) {
          award = settled;
        }
      }
    }
    if (d.mode === 'd20' || (d.kit && (d.kit.type === 'journeycheck' || d.kit.mode === 'd20'))) check = true;
  }
  const host = stage._pkHost || dispatcherOf(stage) || stage.selectOwnerComponent?.();
  const pet = require('../../utils/kit-pet.js')(host, page);
  return { pet, check, rules, receipt, award };
}

// 插槽属于玩法组件，台面隔离的 WXSS 不能选中其中的旧控件。
// 只收起原结果按钮，不移除成绩，也不改变子组件的判定和事件。
const LOCAL_ACTION = {
  countdown: '.oc__go', reaction: '.rk__go', stopwatch: '.sw__go', ballshake: '.bl__cont',
  diceroll: '.g-btn', journeycheck: '.jc__go', scan: '.sc__cont', photocheck: '.pc__cont',
  quiethold: '.qt__res .g-btn', typein: '.ti__res .g-btn', shout: '.sh__res .g-btn',
  steps: '.sp__res .g-btn', walk: '.wk__cont', dailysign: '.ds__cta > cy-btn:first-child',
};
const EYEBROW = {
  countdown: '.oc__k', reaction: '.rk__k', stopwatch: '.sw__k', ballshake: '.bl__k',
  steps: '.sp__k', walk: '.wk__k', quiethold: '.qt__k', typein: '.ti__k',
  bingo: '.gk__k', album: '.gk__k', dailysign: '.ds__title',
};

function conceal(child, selector) {
  if (!child || !selector) return;
  if (child.renderer === 'skyline' && child.applyAnimatedStyle) {
    let id, removed = false;
    const clear = () => {
      removed = true;
      if (id != null) child.clearAnimatedStyle(selector, [id], () => {});
    };
    child.applyAnimatedStyle(selector, () => {
      'worklet';
      return { opacity: 0, transform: 'scale(0)' };
    }, { immediate: true }, res => {
      id = res && res.styleId;
      if (removed) clear();
    });
    return clear;
  }
  if (!child.animate || !child.clearAnimation) return;
  const hidden = { opacity: 0, scale: [0, 0] };
  child.animate(selector, [hidden, hidden], 1);
  return () => child.clearAnimation(selector, { scale: true, opacity: true });
}

function journeyOutcome(host, input) {
  const r = host.receipt;
  if (!r || r.pending || r.settled !== true || r.success !== (input.verdict === 'win')) return input;
  const award = r.r5 ? host.award : r;
  return {
    verdict: input.verdict,
    outcomeRules: award?.outcomeRules || input.outcomeRules || host.rules,
    couponIssued: award?.couponIssued === true || input.couponIssued === true,
    medal: award?.medal || input.medal,
  };
}

Component({
  behaviors: [reducedMotionBehavior],
  options: { multipleSlots: false },
  properties: {
    show: { type: Boolean, value: false },
    // 玩法自己判通过(不走 win 判定屏)时由玩法给 true:整屏点一下继续,替代原来的「继续」钮(2026-11-24 业主)
    doneTap: { type: Boolean, value: false },
    backLabel: { type: String, value: '退出' },
    /* 皮肤名,逐字对应原型 .phone[data-skin=...]:estimate/guess/hidden/predict/
       bingo/draw/qa/qadark/branch;glass = 精准停表的浅色玻璃。空的落到 skin-none(问答暗版)。 */
    skin: { type: String, value: '' },
    limitSeconds: { type: Number, value: 0 },     // 0 = 不限时
    deadlineAt: { type: Number, value: 0 },       // 服务端绝对截止，仅展示并触发回读
    /* 不限时但开局也要数 3-2-1 的玩法(精准停表):它的成绩从第一毫秒起算,
       不数完就开跑等于把「还没准备好」那半秒记进成绩里。 */
    countIn: { type: Boolean, value: false },
    tries: { type: Number, value: 0 },            // 0 = 不限次数
    // 第十二轮 k8 N9:服务端已记下的失手次数。重进时剩余次数 = tries − used,以前每次重进都从满格算,多给一次
    used: { type: Number, value: 0 },
    calibrateLabel: { type: String, value: '' },  // 非空 = 开局前要校准
    calibrateMs: { type: Number, value: 1200 },
    /* 卡框的直给口(2026-12-08 kitsB):不经 cy-playkit 分发、直接摆在故事流里的玩法(D20 检定)没有 kit 可认,
       由玩法自己说「我是哪种、现在是不是内嵌」;两样都给才画卡框。 */
    cardType: { type: String, value: '' },
    cardInline: { type: Boolean, value: false },
    /* 结果自己画(2026-12-08 kitsB,原型 gameApi ok / bad):玩法在卡里自己摆「记号 + 一句 + 继续」和自己的时间条时给 true ——
       台面照常记判定、抛 verdict,但不再盖判定屏、不画顶上那行限时条;判负不是终点(红叉一句淡掉,可以再来),整屏点一下只在通过后才收。 */
    selfResult: { type: Boolean, value: false },
    outcomeRules: { type: Object, value: null },
    couponIssued: { type: Boolean, value: false },
    medal: { type: null, value: null },
  },
  data: {
    // 状态栏高度从系统信息读,不靠 env(safe-area-inset-top):
    // 模拟器里那个 env 返回 0,退出按钮会压在状态栏时钟上(实测)。
    topPad: 44,
    screen: false,
    game: '',
    insetBottom: 44,
    // proto/nav-r7:左上返回钮与玩法名以微信胶囊中线为准(cy-back.wxss .cyb--at);读不到胶囊按状态栏 + 半个 32px 胶囊 + 4px 估
    backMid: 64,
    /* 顶上两行各占多高(px)。原型里它们排在流里、天然把内容顶下去;我们为了让各屏
       自己刷底色改成了绝对定位,就得把这两个高度手动加进 --pk-top。 */
    contentTop: 106,
    triesTop: 106,
    limitLeft: 0,
    limitScale: 1,
    triesTotal: 0,
    triesLeft: 0,
    triesDots: [],
    countingIn: false,
    calibrating: false,
    verdict: '',
    flash: false,
    verdictText: '',
    verdictNeutral: false,
    timedOut: false,
    // 入场(2026-10-23 主人定稿「玩法入场动效」):每次打开 0 → 1,各玩法屏的 .pe 零件按它过渡。
    // peOn 只在入场那两秒为 1,之后各零件的延时归零,别的交互不再被拖慢。
    peGo: 1,
    peOn: 0,
    // 玩法外壳抬头(utils/game-shell.js shellHead):{ station, chapter, lead, label } 或 null
    head: null,
    // 种类角标(utils/kit-kind.js):qa / reason / play / challenge / luck / scan;'' = 不画
    kind: '',
    // 玩法卡框(cardOfHost):内嵌时台面本身是一张卡,眉标 + 右上角种类角标;gkLook = 外观 × 配色类(gk-looks.wxss)
    card: false,
    cardLabel: '',
    cardKind: '',
    srcLabel: '',   // r17-L19 整屏时抬头里的答案来源(现场观察 / 知识题 / 线索推理)
    gkLook: '',
    // 判定圈(原型 dither.js .dring):对 = 彩虹边亮一下,错 = 红边;只在卡框里
    ringOn: false,
    ringBad: false,
    /* 判定圈也画在不带卡框的内嵌玩法外面(VERDICT 1210-7);判定那一下的色差抖字 'ok' / 'bad' / '' */
    ringHost: false,
    chroma: '',
    /* 整屏(原型 fullShell 的 .gfull):外观世界垫在后面(worldBg = 玩家页烘好的静帧),上面压一层本外观的色(gameskin.css 216–220);
       入场 = 淡入 .45s + 1.04 → 1 缩回 .55s(games.css .gfull / .gfull.on)。内嵌(故事流里)两样都没有。 */
    worldBg: '',
    fullLook: false,
    fullIn: false,
    skyFull: false,
    fullTitle: '',
    fullKind: '',
    // 判定那一下的点阵波(utils/dither-wave.js):画布只在这一下存在
    waveOn: false,
    /* 回执兜底那一行 { ok, t, fade, inl } */
    rcpt: null,
    rowWin: false,
    rowFull: false,
    outcomeCard: null,
    outcomeShown: false,
    palKind: '',
    palShown: false,
    resultAction: '',
    resultLift: 0,
    paperHeight: 0,
    resultPet: 'peng',
  },
  observers: {
    show: function (show) {
      /* 回执兜底:向分发器报到 */
      if (show) {
        const host = dispatcherOf(this);
        if (host && host._pkStage !== this) {
          host._pkStage = this;
          this._pkHost = host;
          if (host._syncOutcome && host.data && !host.data.carol && !host.data.inline) host._syncOutcome(show, host.data.kit);
        }
      } else {
        this._clearReceipt();
        if (this._pkHost && this._pkHost._pkStage === this) this._pkHost._pkStage = null;
      }
      /* 外壳抬头与 show 同一拍写进 data:第一帧就带着站名 / 引子画出来,不先空一帧再补(补的那一下就是跳动) */
      const c = show ? cardOfHost(this) : { card: false, src: '', label: '', kind: '', look: '', inline: false, world: '' };
      this._storyWave = c.story;
      if (c.screen && !this.data.screen && this._safeTop) this._applySafeTop();
      if (!!c.screen !== this.data.screen || (c.game || '') !== this.data.game) {
        this.setData({ screen: !!c.screen, game: c.game || '' });
      }
      // 猜数字还会在故事顶栏写题目，整屏展示期间仅保留调频盘的题目。
      const titleOwner = c.screen && this._pkHost?.data.kit?.type === 'estimate' ? 'estimate' : c.game;
      if (this._game !== titleOwner) {
        this._game = titleOwner;
        this._restoreTitle?.();
        this._restoreTitle = null;
        const estimate = titleOwner === 'estimate';
        const selector = estimate ? '.fx-story__kitq' : EYEBROW[titleOwner];
        if (selector && typeof wx !== 'undefined' && wx.nextTick) wx.nextTick(() => {
          if (this._game !== titleOwner) return;
          let owner = this.selectOwnerComponent();
          if (estimate) {
            const host = this._pkHost;
            owner = host?.selectOwnerComponent?.();
            if (!owner && typeof getCurrentPages === 'function') {
              const page = getCurrentPages().slice(-1)[0];
              if (host && page?.selectComponent?.('#playKit') === host) owner = page;
            }
          }
          this._restoreTitle = conceal(owner, selector);
        });
      }
      if (c.screen) {
        c.full = '';
        if (c.game) c.world = '';
        c.fullKind = '';
      }
      const head = show && !c.screen ? shellHeadOf(this) : null;
      if (head !== this.data.head) this.setData({ head });
      const kind = show && head ? kindOfHost(this) : '';
      if (kind !== this.data.kind) this.setData({ kind });
      if (show && !c.card && this.data.cardInline && CARD_TYPES[this.data.cardType]) { c.card = true; c.kind = kitKind.kindOf({ type: this.data.cardType }); }
      if (c.card !== this.data.card || c.label !== this.data.cardLabel || c.kind !== this.data.cardKind || c.look !== this.data.gkLook) {
        this.setData({ card: c.card, cardLabel: c.label, cardKind: c.kind, gkLook: c.look });
      }
      // 整屏(非内嵌)没有眉标,答案来源写在抬头那一行;内嵌时已并进眉标,不重复
      const srcLabel = show && !c.card ? (c.src || '') : '';
      if (srcLabel !== this.data.srcLabel) this.setData({ srcLabel });
      if ((c.full || '') !== this.data.fullTitle) this.setData({ fullTitle: c.full || '', fullKind: c.fullKind || '' });
      const world = show && !c.inline && !this.data.cardInline ? c.world : '';
      if (world !== this.data.worldBg) this.setData({ worldBg: world });
      // 整屏 + 认出外观:台面自己铺原型 .gfull 的底(gameskin.css:46 / :140 background-color:--gk-card);
      // 没有这一层时纸本整屏玩法落在皮肤缺省的近黑底上,纸本墨色字 / 纸色图框全看不见(FEEDBACK 1210,lead 纸本 找东西 全黑)
      const fullLook = !!(show && !c.game && c.look && !c.inline && !this.data.cardInline);
      if (fullLook !== this.data.fullLook) this.setData({ fullLook });
      // Skyline 整屏版式(st--skyfull + scroll-view 体):开着就一直挂,只随 show 关掉;不跟入场标志 fullIn(2.8s 后就清)走(真机 z42 Q91b)
      const skyFull = !!(show && this.renderer === 'skyline' && !c.inline && !this.data.cardInline);
      if (skyFull !== this.data.skyFull) this.setData({ skyFull });
      if (!show || this.data.reducedMotion) { this._entered = false; this._clearEnter(); if (this.data.peGo !== 1 || this.data.peOn || this.data.fullIn) this.setData({ peGo: 1, peOn: 0, fullIn: false }); return; }
      /* 真机 z37(Skyline):交答案后页面整体回写 playKit,show 同值又设一遍、数据监听照样触发(官方:监听 setData 涉及的字段,值没变也触发),
         入场整段重放 —— 零件 opacity 回 0、整屏版式类 st--skyfull 切换,整张玩法空白 1–2 秒才回来。入场只在 show 由关到开时放一次 */
      if (this._entered) return;
      this._entered = true;
      this._clearEnter();
      this.setData({ peGo: 0, peOn: 1, fullIn: !c.inline && !this.data.cardInline });
      // 先让「起点」那一帧落地,再翻到 1 —— 同一帧里设的话过渡没有起点
      this._peT1 = setTimeout(() => this.setData({ peGo: 1 }), 60);
      this._peT2 = setTimeout(() => this.setData({ peOn: 0, fullIn: false }), 2800);
    },
    'show, verdict, outcomeRules, couponIssued, medal': function (show, verdict, outcomeRules, couponIssued, medal) {
      const full = show && (verdict === 'win' || verdict === 'fail') && resultHost(this);
      // 签和拍物会随自身动画刷新台面属性；派发器上的本局回执仍是唯一来源。
      if (full && !outcomeRules && this._pkHost &&
          (this.data.game === 'dailysign' || this.data.game === 'objectcard')) {
        outcomeRules = this._pkHost._resultRules;
      }
      const input = { verdict, outcomeRules, couponIssued, medal };
      const next = show ? buildOutcomeCard(full && full.receipt ? journeyOutcome(full, input) : input) : null;
      if (full) return this._presentOutcome(verdict, next, full);
      if (this.data.resultAction) {
        this._clearOutcomeTimer();
        this._clearPalTimer();
        this.setData({ resultAction: '', resultLift: 0, outcomeCard: null, outcomeShown: false, palKind: '', palShown: false });
      }
      let dirty = false;
      let nextOutcomeCard = this.data.outcomeCard;
      let nextOutcomeShown = this.data.outcomeShown;
      let nextPalKind = this.data.palKind;
      let nextPalShown = this.data.palShown;
      if (JSON.stringify(next) !== JSON.stringify(this.data.outcomeCard)) { nextOutcomeCard = next; dirty = true; }
      const isJudged = show && !!next && (verdict === 'win' || verdict === 'fail');
      if (!isJudged) {
        this._clearOutcomeTimer();
        if (this.data.outcomeShown) { nextOutcomeShown = false; dirty = true; }
      } else if (this.data.reducedMotion) {
        this._clearOutcomeTimer();
        if (!this.data.outcomeShown) { nextOutcomeShown = true; dirty = true; }
      } else if (!this.data.outcomeShown && !this._outcomeT) {
        this._outcomeT = setTimeout(() => {
          this._outcomeT = null;
          if (this.data.show && this.data.outcomeCard) this.setData({ outcomeShown: true });
        }, OUTCOME_HOLD_MS);
      }
      const palKind = show && (verdict === 'win' || verdict === 'fail') ? verdict : '';
      if (!palKind) {
        this._clearPalTimer();
        if (this.data.palKind) { nextPalKind = ''; dirty = true; }
        if (this.data.palShown) { nextPalShown = false; dirty = true; }
      } else if (this.data.reducedMotion) {
        this._clearPalTimer();
        if (this.data.palKind !== palKind) { nextPalKind = palKind; dirty = true; }
        if (!this.data.palShown) { nextPalShown = true; dirty = true; }
      } else if (this.data.palKind !== palKind) {
        this._clearPalTimer();
        nextPalKind = palKind;
        nextPalShown = false;
        dirty = true;
        this._palT = setTimeout(() => {
          this._palT = null;
          if (this.data.show && this.data.palKind === palKind) this.setData({ palShown: true });
        }, 16);
      }
      if (dirty) this.setData({ outcomeCard: nextOutcomeCard, outcomeShown: nextOutcomeShown, palKind: nextPalKind, palShown: nextPalShown });
    },
    'show, deadlineAt': function (show, deadlineAt) {
      if (!show) { this._stopServerDeadline(); return; }
      if (deadlineAt > 0) this._syncServerDeadline(); else this._stopServerDeadline();
    },
    'show, tries, limitSeconds, used': function (show, tries, limitSeconds, used) {
      if (!show) { this._stopAll(); return; }
      const n = tries > 0 ? tries : 0;
      const top = this._layout(limitSeconds > 0 || this.data.deadlineAt > 0, n > 0);
      this.setData({
        contentTop: top.contentTop,
        triesTop: top.triesTop,
        triesTotal: n, triesLeft: Math.max(0, n - (used > 0 ? Math.floor(used) : 0)),
        triesDots: Array.from({ length: n }, (_, i) => i),
        // 还没开跑时条是**满**的、读数是总时长。初值留 0 的话,
        // 玩家在 3-2-1 那两秒里看到的是「限时 0s」—— 像是已经超时了
        limitLeft: this.data.deadlineAt > 0 ? Math.max(0, Math.ceil((this.data.deadlineAt - Date.now()) / 1000)) : limitSeconds > 0 ? limitSeconds : 0,
        limitScale: 1,
      });
    },
  },
  lifetimes: {
    attached() {
      try {
        const info = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
        if (info && info.statusBarHeight > 0) {
          /* topPad 是异步读回来的,读到之后那两行的位置和内容起点都要跟着重算 ——
             只 setData topPad 的话,--pk-top 还停在默认 44 那一版上。 */
          let backMid = info.statusBarHeight + 20;
          try { const m = wx.getMenuButtonBoundingClientRect(); if (m && m.height > 0) backMid = Math.round(m.top + m.height / 2); } catch (e) { /* 拿不到胶囊用估值 */ }
          const safe = info.safeArea && info.screenHeight ? info.screenHeight - info.safeArea.bottom : 0;
          const topPad = Math.max(info.statusBarHeight, backMid - 22);
          this._safeTop = { topPad, backMid: topPad + 22, insetBottom: Math.max(44, (safe || 0) + 10) };
          if (this.data.screen) this._applySafeTop();
          else this.setData({ topPad: info.statusBarHeight, backMid });
          const top = this._layout(this.data.limitSeconds > 0 || this.data.deadlineAt > 0, this.data.triesTotal > 0);
          this.setData({ contentTop: top.contentTop, triesTop: top.triesTop });
        }
      } catch (e) { /* 读不到就用默认 44,不让一次读取失败把整屏顶掉 */ }
    },
    detached() { this._game = ''; this._restoreTitle?.(); clearTimeout(this._chromaT); clearTimeout(this._revealT); clearTimeout(this._revealT2); clearTimeout(this._revealT3); this._clearReceipt(true); this._clearOutcomeTimer(); this._clearPalTimer(); if (this._pkHost && this._pkHost._pkStage === this) this._pkHost._pkStage = null; this._waveHidden = true; this._stopAll(); this._stopServerDeadline(); this._clearEnter(); if (this._flashT) { clearTimeout(this._flashT); this._flashT = null; } if (this._ringT) { clearTimeout(this._ringT); this._ringT = null; } },
  },
  pageLifetimes: { hide() { this._waveHidden = true; this._stopWave(); this._stopTick(); this._stopServerDeadline(); },
    show() {
      this._waveHidden = false;
      if (this.data.show && this.data.deadlineAt > 0) this._syncServerDeadline();
      // L02-024
      if (this.data.show && this._deadline && !this._done && !this._tick && this._runTotal > 0) this._startTick(this._runT0, this._runTotal);
    } },
  methods: {
    _clearEnter() { clearTimeout(this._peT1); clearTimeout(this._peT2); },
    _clearOutcomeTimer() { if (this._outcomeT) { clearTimeout(this._outcomeT); this._outcomeT = null; } },
    _hideAction(run) {
      const child = this.selectOwnerComponent();
      const game = this.data.game;
      const selector = child?.data.mode === 'd20' ? '.g-btn' :
        game === 'objectcard' && child.data.phase === 'note' ? '.oc__bar--one .sbtn2' :
        LOCAL_ACTION[game] || '.gres .sbtn2';
      if (!run.retry || game === 'predict' || (game === 'objectcard' && child.data.phase === 'note')) {
        this._restoreAction = conceal(child, selector);
      }
    },
    _applySafeTop() {
      const { topPad, backMid, insetBottom } = this._safeTop;
      this.setData({ topPad, backMid, insetBottom });
    },
    _clearPalTimer() {
      this._restoreAction?.();
      this._restoreAction = null;
      clearTimeout(this._palT);
      clearTimeout(this._cheerT);
      clearTimeout(this._hopT);
      this._palT = this._cheerT = this._hopT = null;
      this._result = null;
    },
    _presentOutcome(kind, card, host) {
      const reduced = !!this.data.reducedMotion;
      let run = this._result;
      const kit = this._pkHost && this._pkHost.data.kit;
      const key = kit && JSON.stringify([kit.type, kit.sessionId, kit.nodeId]);
      if (this._pkHost && this._pkHost.data.art) {
        this._stopTick();
        this._stopDeadline();
      }
      const start = !run || run.key !== key || run.kind !== kind || run.reduced !== reduced;
      if (start) {
        this._clearOutcomeTimer();
        this._clearPalTimer();
        run = this._result = { key, kind, reduced, retry: kind === 'fail' && !host.check };
      } else if (JSON.stringify(card) === JSON.stringify(this.data.outcomeCard)) return;

      // 迟到的奖励只更新卡片和让位距离，不重播、不延长等待。
      const resizePet = !start && this.data.palShown && !!run.card !== !!card;
      run.card = card;
      if (start && !reduced) {
        this._outcomeT = setTimeout(() => {
          this._outcomeT = null;
          if (run === this._result) this.setData({ outcomeShown: true });
        }, OUTCOME_HOLD_MS);
        this._palT = setTimeout(() => {
          this._palT = null;
          if (run !== this._result) return;
          this._placePet(run);
          this.setData({ palShown: true });
        }, OUTCOME_HOLD_MS + (card ? 260 : 0));
      }
      const afterRender = () => {
        if (run !== this._result) return;
        if (resizePet) this.selectComponent?.('#resultPet')?.put({ x: 0, near: card ? .83 : 1 });
        if (start && this.data.game) this._hideAction(run);
        if (start && reduced && typeof wx !== 'undefined' && wx.nextTick) wx.nextTick(() => {
          if (run === this._result) this._placePet(run);
        });
        const bingo = this.data.game === 'bingo';
        if ((!card && !bingo) || !this.createSelectorQuery) return;
        const query = this.createSelectorQuery().select('.st').boundingClientRect();
        if (card) query.select('.st__content').boundingClientRect();
        query.exec(([screen, box]) => {
          if (!screen || (card && !box) || run !== this._result || run.card !== card) return;
          const edge = screen.height - this.data.insetBottom - 68 - 128;
          const room = edge - this.data.contentTop;
          const height = card ? Math.min(Math.ceil(box.height), Math.floor(screen.height * .48), Math.max(72, room)) : 0;
          const child = bingo && this.selectOwnerComponent();
          if (!child?.createSelectorQuery) return this.setData({ paperHeight: height, resultLift: Math.max(0, height - 104) });
          // 九宫格的连线奖励在插槽内。按实际换行后的末行让位，不挪宠物和白卡。
          child.createSelectorQuery().select('.gk').boundingClientRect()
            .select('.gres__t').boundingClientRect().exec(([grid, label]) => {
              if (run !== this._result || run.card !== card) return;
              const bottom = grid && label ? label.bottom - grid.top : 0;
              this.setData({ paperHeight: height, resultLift: Math.max(0, Math.ceil(bottom - (edge - height))) });
            });
        });
      };
      if (start) {
        this.setData({ outcomeCard: card, palKind: kind, palShown: reduced, outcomeShown: reduced,
          resultPet: host.pet, resultLift: 0, paperHeight: 0, resultAction: run.retry ? '再试一次' : '继续' }, afterRender);
      } else if (!card) {
        this.setData({ outcomeCard: card, paperHeight: 0, resultLift: 0 }, afterRender);
      } else {
        this.setData({ outcomeCard: card }, afterRender);
      }
    },
    _placePet(run) {
      const pet = this.selectComponent && this.selectComponent('#resultPet');
      if (!pet || !pet.put) return;
      pet.put({ x: 0, near: run.card ? .83 : 1 });
      if (run.kind === 'fail') return pet.act('sad');
      if (run.reduced) return;
      pet.act('walk');
      this._cheerT = setTimeout(() => {
        if (run !== this._result) return;
        pet.act('cheer', 2360);
        pet.hop(3);
        this._hopT = setTimeout(() => { if (run === this._result) pet.hop(1); }, 600);
      }, this.data.outcomeCard ? 380 : 640);
    },
    onResultTap() {
      const run = this._result;
      if (!run || run.used || !this.data.palShown || !this.data.show) return;
      run.used = true;
      const host = this._pkHost;
      if (host && (host._pkStage !== this || !host.data.show)) return;
      if (this.data.game === 'ballshake' && !run.retry) return this.selectOwnerComponent().onContinue();
      if (this.data.game === 'objectcard' && !host?.data.kit?.terminal) {
        const child = this.selectOwnerComponent();
        if (run.retry && child.data.phase === 'retry') {
          this.setData({ verdict: '' });
          return child.onShutter();
        }
        if (!child.data.pillReady) { run.used = false; return; }
        return child.onPill();
      }
      if (run.retry) {
        const kit = host && host.data.kit;
        if (kit && kit.terminal) {
          if (kit.canRetry === true && host.data.retryHere) host.onRetry();
          return;
        }
        // 非终局只撤反馈；次数、冷却和再次提交仍由原玩法控制。
        if (this.data.selfResult) return this.setData({ verdict: '' });
      }
      if (this.data.cardType === 'journeycheck' || (this.data.selfResult && (!this._done || run.kind === 'fail'))) {
        return this.triggerEvent('back');
      }
      this.onStageTap();
    },
    /* 顶上那两行谁在、谁不在,决定内容从哪儿开始。
       ⚠️ 不能写死:2026-09-16 之前限时条从来喂不到值、永远不显示,于是写死的
       `topPad + 62` 一直看着没问题;接通那天起它就正好压在题干上。 */
    _layout(hasLimit, hasTries) {
      const BASE = 62;      // 退出按钮那一行之下
      const LIMIT_H = 40;   // 限时条整行(含间距)
      const TRIES_H = 38;   // 还能错整行(含间距)
      const pad = this.data.topPad;
      const triesTop = pad + BASE + (hasLimit ? LIMIT_H : 0);
      /* ⚠️ 键名别叫 tries/content:observer 正监听属性 `tries`,返回一个同名键
         在形状上分不清「读它」还是「写它」—— 自触发 observer 门禁会判红,
         而那条门禁防的是死循环打挂运行时且一条错都不报。 */
      return {
        triesTop: triesTop,
        contentTop: triesTop + (hasTries ? TRIES_H : 0),
      };
    },

    _shellHeadOf: shellHeadOf,
    _buildOutcomeCard: buildOutcomeCard,

    _stopServerDeadline() { if (this._serverTick) clearInterval(this._serverTick); this._serverTick = null; },
    _syncServerDeadline() {
      this._stopServerDeadline();
      const deadline = this.data.deadlineAt;
      const top = this._layout(true, this.data.triesTotal > 0);
      const tick = () => {
        const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
        this.setData({ limitLeft: left, contentTop: top.contentTop, triesTop: top.triesTop });
        if (!left) {
          this._stopServerDeadline();
          if (this._reportedServerDeadline !== deadline) {
            this._reportedServerDeadline = deadline; this.triggerEvent('deadline');
          }
        }
      };
      tick();
      if (deadline > Date.now()) this._serverTick = setInterval(tick, 1000);
    },

    _stopTick() { if (this._tick) { clearInterval(this._tick); this._tick = null; } },
    _stopDeadline() { if (this._deadline) { clearTimeout(this._deadline); this._deadline = null; } },
    _stopBurn() { if (this._burn) { clearTimeout(this._burn); this._burn = null; } this._burning = false; },
    _stopAll() {
      this._stopWave(); this._stopTick(); this._stopDeadline(); this._stopBurn(); this._clearOutcomeTimer(); this._clearPalTimer();
      this._done = false;
      this.setData({ countingIn: false, calibrating: false, verdict: '', verdictText: '', rowWin: false, rowFull: false, outcomeShown: false, palKind: '', palShown: false });
    },

    /** 开一局。校准 → 3-2-1 → 真正开跑,缺哪步跳哪步。 */
    begin(options) {
      this._done = false;
      this._clearReceipt();
      this._clearOutcomeTimer();
      this._clearPalTimer();
      this.setData({ verdict: '', verdictText: '', timedOut: false, rowWin: false, rowFull: false, outcomeShown: false, palKind: '', palShown: false });
      if (options && options.immediate === true) { this._run(); return; }
      if (this.data.calibrateLabel) { this.setData({ calibrating: true }); return; }
      this._afterCalibrate();
    },
    onCalibrateTick() { this.triggerEvent('calibratetick'); },
    onCalibrated() {
      this.setData({ calibrating: false });
      this.triggerEvent('calibrated');
      this._afterCalibrate();
    },
    _afterCalibrate() {
      // 3-2-1 给限时的、以及自己要求数的那些:计时从看到题那一刻起跳的话,人还在读题就在扣秒
      if (this.data.limitSeconds > 0 || this.data.countIn) { this.setData({ countingIn: true }); return; }
      this._run();
    },
    onCountedIn() { this.setData({ countingIn: false }); this._run(); },

    _run() {
      const total = this.data.limitSeconds;
      if (total > 0) {
        const t0 = Date.now();
        this.setData({ limitLeft: total, limitScale: 1 });
        this._startTick(t0, total);
        // ★ 截止时刻单独钉死:逐拍刷新会被后台限频,只靠它就永远不会超时
        this._stopDeadline();
        this._deadline = setTimeout(() => this.failByTime(), total * 1000 + 60);
      }
      this.triggerEvent('run');
    },

    _startTick(t0, total) {
      this._runT0 = t0; this._runTotal = total;
      this._stopTick();
      const paint = () => {
        const left = Math.max(0, Math.ceil(total - (Date.now() - t0) / 1000));
        const limitScale = limitPercent(left, total) / 100;
        if (left === this.data.limitLeft && limitScale === this.data.limitScale) return;
        this.setData({ limitLeft: left, limitScale });
      };
      if (Date.now() - t0 >= 1000) paint();
      this._tick = setInterval(paint, 1000);
    },
    /** 错一次。返回是否已经用完 —— 用完由调用方决定要不要直接判负。 */
    miss() {
      if (this.data.triesTotal <= 0) return false;
      const left = Math.max(0, this.data.triesLeft - 1);
      this.setData({ triesLeft: left });
      return left === 0;
    },

    win(text, opts) {
      if (this._done) return;
      this._done = true;
      this._stopTick(); this._stopDeadline();
      // 判对的触感只此一处图案(原型 games.js:74 vibrate([15, 40, 25]) 一次):玩法自己的结果行随后还会震时传 noHaptic
      if (!(opts && opts.noHaptic)) judgeHaptic.ok(this);
      /* 判对不盖判定屏(原型 gameApi.ok 只在卡里追加一行):内嵌排在内容下面;整屏浮在靠下,
         另加一颗「继续」(原型 fullShell 那行的 sbtn('继续'),VERDICT 1210-5),点它冒泡到 onStageTap 走原来的继续。neutral 照旧 */
      const rowWin = !this.data.selfResult && !(opts && opts.neutral);
      const rowFull = rowWin && !(this.data.cardInline || cardOfHost(this).inline);
      this.setData({ verdict: 'win', verdictText: text || '', verdictNeutral: !!(opts && opts.neutral), timedOut: false, rowWin, rowFull });
      // 整屏不等那一拍:当场摆 ✓ 一行(不留定时器);玩法随后自己画了 ✓ 由 markSeen 让位
      if (rowFull) { if (!this._ownVerdict(true)) this.setData({ rcpt: { ok: true, t: String(text || ''), fade: false, inl: false } }); } else if (rowWin) this.receipt(true, text || '');
      this.triggerEvent('verdict', { kind: 'win' });
    },
    /** 判负。timedOut 决定屏上那两个字是「时间到」还是「失败」。 */
    fail(timedOut) {
      if (this._done) return;
      this._done = true;
      this._stopTick(); this._stopDeadline();
      judgeHaptic.bad(this);   // 原型 games.js:77 vibrate(60) 一次
      this.setData({ verdict: 'fail', verdictText: '', timedOut: !!timedOut });
      this.triggerEvent('verdict', { kind: 'fail', timedOut: !!timedOut });
    },
    /* 时间到:先让屏上的内容烧掉(原型 .burning + burnaway 1.5s),烧完才出判定屏。
       直接弹判定屏的话,「时间到」这件事只剩两个字,玩家看不到它是怎么没的。
       减动效跳过这一段 —— 烧的是观感,判定不能等。 */
    failByTime() {
      if (this._done || this._burning) return this.fail(true);
      if (this.data.reducedMotion) return this.fail(true);
      this._burning = true;
      this.triggerEvent('burn');
      this._burn = setTimeout(() => { this._burn = null; this.fail(true); }, BURN_MS);
    },

    /** 答错时玩法会调 stage.nudge()。2026-10-29 业主不要整屏抖动;2026-11-24 业主:答错轻轻闪一下红可以。
        挂上即亮、下一拍摘掉,靠过渡淡出(不加 keyframes);减弱动态不闪,判错的信息仍在那一行的红上。 */
    nudge() {
      // 1219 R6 BUG-8:判错的结果行推进可见范围不跟动效走 —— 以前推卡只在 ring() 里,减弱动态时这里直接 return,
      // 判错的 ✗ 与回复永远停在屏底下面
      if (this.data.reducedMotion) { this._revealInline(); return; }
      if (this._flashT) clearTimeout(this._flashT);
      this.setData({ flash: true });
      this._flashT = setTimeout(() => { this._flashT = null; this.setData({ flash: false }); }, 60);
      this.ring(true);
    },

    /** 判定圈(原型 dither.js .dring):卡框外一圈发丝边亮起再淡。对 = 彩虹 1.9s,错 = 红 0.7s。
        只在卡框里;减弱动态不画(WXSS 里 .pk--reduced 直接藏)。玩法判对时调 stage.ring(false)。 */
    ring(bad) {
      // 同一下判定经好几层进来(玩法自己 / 回执兜底 / 分发器):400ms 内同极性只画一次
      const now = Date.now();
      if (this._ringAt && this._ringBad === !!bad && now - this._ringAt < 400) return;
      this._ringAt = now; this._ringBad = !!bad;
      this.wave(bad);
      // 原型 .dring 只在内嵌卡外(.gk--full>.dring{display:none});自画卡的内嵌玩法也圈(VERDICT 1210-7)
      const inl = this._revealInline();
      if (!inl || this.data.reducedMotion) return;
      if (!this.data.card && !this.data.ringHost) this.setData({ ringHost: true });
      if (this._ringT) clearTimeout(this._ringT);
      this.setData({ ringOn: true, ringBad: !!bad });
      // 原型 @keyframes dring:30% 处到峰(.95),之后退到 0 —— 对 1.9s → 570ms 升、1330ms 退;错 .7s → 210ms 升、490ms 退(FEEDBACK 1210)
      this._ringT = setTimeout(() => { this._ringT = null; this.setData({ ringOn: false }); }, ms(bad ? RING_UP_BAD : RING_UP_OK));
    },

    /** 刚按下的位置(屏上坐标):点阵波从这儿扫出去(原型 spring.js 的 LAST_PRESS)。只记数,不 setData。 */
    onPress(e) {
      const t = e && e.touches && e.touches[0];
      if (t && typeof t.clientX === 'number') this._press = { x: t.clientX, y: t.clientY };
    },
    _stopWave(keepCanvas) {
      const w = this._wave;
      this._wave = null;
      if (w) {
        clearTimeout(w.timer);
        clearTimeout(w.retry);
        const stop = w.stop;
        w.stop = null;
        stop?.();
      }
      if (!keepCanvas && this.data.waveOn) this.setData({ waveOn: false });
    },
    // 同一判定只扫一次。换波时复用节点，取消后旧查询不能再启动画布。
    wave(bad) {
      if (this.data.reducedMotion || !this.data.show) return;
      if (this._waveHidden || this._waveBad === !!bad && Date.now() - this._waveAt < 400) return;
      this._waveAt = Date.now(); this._waveBad = !!bad;
      this._chroma(bad);
      if (typeof wx === 'undefined' || typeof wx.createSelectorQuery !== 'function') return;
      this._stopWave(true);
      const w = this._wave = {};
      if (!noAnim(this)) {
        const { frames, duration } = ditherWave.wobble(!!bad);
        try { this.animate('.st__body', frames, duration, () => { this.clearAnimation('.st__body', { scale: true }); }); } catch (e) { /* 老基础库 */ }
      }
      const off = () => { if (this._wave === w) this._stopWave(); };
      w.timer = setTimeout(off, ms((bad ? ditherWave.DUR_BAD : ditherWave.DUR_OK) + 600));
      const start = () => {
        if (this._wave !== w || w.stop) return;
        try {
          const q = this.createSelectorQuery?.() || wx.createSelectorQuery().in(this);
          q.select('#st-wave').fields({ node: true, size: true });
          q.select('#st-wave').boundingClientRect();
          q.exec(res => {
            if (this._wave !== w || w.stop) return;
            const r = res?.[0], box = res?.[1];
            if (!r?.node || !(r.width > 0 && r.height > 0)) {
              if (w.retry == null) w.retry = setTimeout(start, 50);
              else off();
              return;
            }
            try {
              w.stop = ditherWave.run(r.node, { width: r.width, height: r.height, left: box?.left, top: box?.top, dpr: pixelRatio(this._storyWave) }, this._press, !!bad, () => { w.stop = null; off(); });
            } catch (e) { off(); }
          });
        } catch (e) { off(); }
      };
      if (this.data.waveOn) start(); else this.setData({ waveOn: true }, start);
    },

    /* 回执兜底(VERDICT.md S2):等一拍,卡里没有同极性的记号 / gres / 判定屏才补 ✓ / ✗ + 一句;判错 2.2s 淡、2.7s 收 */
    markSeen(pol, delta) {
      const m = this._marks || (this._marks = { ok: 0, no: 0 });
      if (pol !== 'ok' && pol !== 'no') return;
      m[pol] = Math.max(0, m[pol] + (delta || 0));
      const r = this.data.rcpt;
      if (delta >= 0 && r && r.ok === (pol === 'ok')) this._clearReceipt();   // 玩法后来自己画了:让位
    },
    _ownVerdict(ok) {
      if (this.data.verdict && !this.data.selfResult && !this.data.rowWin) return true;
      const m = this._marks;
      if (m && (ok ? m.ok : m.no) > 0) return true;
      const owner = typeof this.selectOwnerComponent === 'function' ? this.selectOwnerComponent() : null;
      const g = owner && owner.data ? owner.data.gres : null;
      return !!(g && !!g.ok === !!ok);
    },
    _clearReceipt(silent) {
      clearTimeout(this._rcptT); clearTimeout(this._rcptFade); clearTimeout(this._rcptDrop);
      this._rcptT = this._rcptFade = this._rcptDrop = null;
      if (!silent && this.data.rcpt) this.setData({ rcpt: null });
    },
    receipt(ok, text) {
      ok = !!ok;
      if (!this.data.show) return;
      clearTimeout(this._rcptT);
      this._rcptT = setTimeout(() => {
        this._rcptT = null;
        if (!this.data.show || this._ownVerdict(ok)) return;
        clearTimeout(this._rcptFade); clearTimeout(this._rcptDrop);
        const c = cardOfHost(this);
        this.setData({ rcpt: { ok, t: String(text || ''), fade: false, inl: !!(c.inline || this.data.cardInline) } });
        const waved = this._waveBad === !ok && Date.now() - (this._waveAt || 0) < 800;   // 玩法刚扫过同一种波就不重来
        if (ok) { judgeHaptic.ok(this); if (!waved) this.ring(false); } else { judgeHaptic.bad(this); if (!waved) this.nudge(); }
        if (ok) return;
        this._rcptFade = setTimeout(() => { this._rcptFade = null; if (this.data.rcpt && !this.data.rcpt.ok) this.setData({ 'rcpt.fade': true }); }, ms(RCPT_FADE_MS));
        this._rcptDrop = setTimeout(() => { this._rcptDrop = null; if (this.data.rcpt && !this.data.rcpt.ok) this.setData({ rcpt: null }); }, ms(RCPT_DROP_MS));
      }, RCPT_CHECK_MS);
    },

    /** 原型 gameApi.ok / bad 追加结果行后 60ms:r.scrollIntoView({ block: 'nearest' })(games.js:75)。
        内嵌卡判定之后,卡底(判定那一行在卡的最后)落在故事滚动区可见范围下面,就把故事往上推到正好露出卡底;
        在可见范围里不动。卡比一屏还高时同样对齐卡底(那一行就在那儿)。不在故事流里(编辑预览等)查不到滚动区,不动。 */
    _revealDelta: revealDelta,   // 纯算法出口,供单测
    /** 内嵌卡就排一次推卡;返回是不是内嵌 */
    _revealInline() {
      const inl = !!(this.data.card || this.data.cardInline || cardOfHost(this).inline);
      if (inl) this._revealSoon();
      return inl;
    },
    _revealSoon() {
      clearTimeout(this._revealT); clearTimeout(this._revealT2);
      this._revealT = setTimeout(() => { this._revealT = null; this._reveal(); }, 80);
      // 结果行带入场(pk-in)、反馈句晚一拍才到:排完再看一次,已露出就不动
      this._revealT2 = setTimeout(() => { this._revealT2 = null; this._reveal(); }, 450);
      // 1219 R6 BUG-8:站点失败回复可能比 ✗ 晚一次回写才到,再看一次(已露出就不动)
      clearTimeout(this._revealT3);
      this._revealT3 = setTimeout(() => { this._revealT3 = null; this._reveal(); }, 1100);
    },
    _reveal() {
      if (!this.data.show || typeof wx === 'undefined' || typeof wx.createSelectorQuery !== 'function') return;
      const q = wx.createSelectorQuery();
      q.in(this).select('.st').boundingClientRect();
      wx.createSelectorQuery().select('.chfull__scroll').fields({ node: true, rect: true, scrollOffset: true }).exec((res) => {
        const view = res && res[0];
        if (!view || !view.node || typeof view.node.scrollTo !== 'function') return;
        q.exec((r) => {
          const card = r && r[0];
          const delta = revealDelta(card, view, revealGap());
          if (delta > 0) view.node.scrollTo({ top: (Number(view.scrollTop) || 0) + delta, animated: !this.data.reducedMotion });
        });
      });
    },

    /** 原型 .dchroma / .dchroma-bad:判定那一下字边出彩色(错 = 红)错位再收回(对 .6s,错 .45s)。
        没有逐帧动画:挂类 → 换成弱一档 → 摘掉,text-shadow 过渡接着走(WXSS .st--chroma*)。 */
    _chroma(bad) {
      clearTimeout(this._chromaT);
      // 原型 dchroma .6s:0 → 25%(150ms)满 → 60%(360ms)弱一档 → 100%(600ms)无;dchromaBad .45s:0 → 30%(135ms)满 → 100%(450ms)无。
      // 每一段一个类,类上写这一段的过渡时长;最后一段(-end)也要有自己的时长,否则摘类那一下字边是「啪」地没的(FEEDBACK 1210)
      const plan = bad ? [['bad', 135], ['bad-end', 315]] : [['ok', 150], ['ok2', 210], ['ok-end', 240]];
      const go = (i) => {
        if (i >= plan.length) { this._chromaT = null; this.setData({ chroma: '' }); return; }
        this.setData({ chroma: plan[i][0] });
        this._chromaT = setTimeout(() => go(i + 1), ms(plan[i][1]));
      };
      go(0);
    },
    /** 分发器看见服务端刚判对 / 判错(任何玩法,内嵌和整屏都算):补那一下波 + 圈 + 色差(VERDICT 1210-7)。
        玩法自己已经扫过的,ring / wave 的去重会挡掉。 */
    judged(ok) {
      if (!this.data.show) return;
      if (ok) this.ring(false); else this.nudge();
    },

    /** 判定结束(通过 / 失败 / 超时)或玩法自判完成(doneTap)后整屏点一下继续 / 退出。向外冒泡跨组件,宿主 cy-playkit 接住收起。 */
    onStageTap(e) {
      if (e && this.data.resultAction) return;
      const verdict = this.data.verdict;
      if (verdict !== 'win' && (verdict !== 'fail' || this.data.selfResult) && !this.data.doneTap) return;
      this.triggerEvent('verdicttap', { kind: verdict || 'done', timedOut: !!this.data.timedOut }, { bubbles: true, composed: true });
    },

    onBack() { this._stopAll(); this._stopServerDeadline(); this.triggerEvent('back'); },
  },
});
