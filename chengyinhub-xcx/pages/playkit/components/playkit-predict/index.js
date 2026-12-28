// cy-playkit-predict · 预测(2026-12-07 改照原型 web/src/world/games.js KIT.predict:一列选项 + 「就选它」)
//
// ★ 押完**不当场出结果**:到点由商家公布,可能是三天后。押定那一下只出「已记下你的预测 · 揭晓时间」(原型 api.ok),
// 揭晓 / 作废由服务端回执带来,再写成同一块里的一句。旧版圆柱转盘与火漆印是更早一版原型(playkit.html)的样子,已按新原型去掉。

const reducedMotionBehavior = require('../../../../behaviors/reduced-motion.js');
const gkAnswer = require('../../utils/gk-answer.js');
const gkInline = require('../../utils/gk-inline.js');
const gkResult = require('../../utils/gk-result.js');
const { toList } = require('../../utils/kit-list.js');

/** 服务端记下的本人选项在第几张;没有或对不上就是 -1。 */
function mineIndex(options, key) {
  if (!key) return -1;
  return (options || []).findIndex((o, i) => String(o.key || ('k' + i)) === String(key));
}

/** 原型 gameApi:判对 = 彩色抖点波(台面 ring(false)),判错 = 红波(台面 nudge());波由台面画,这里只报一声 */
function stageWave(comp, bad) { gkResult.judge(comp, bad); }

function setStageVerdict(comp, verdict) {
  const stage = comp && typeof comp.selectComponent === 'function' ? comp.selectComponent('#cy-play-stage') : null;
  if (!stage || typeof stage.setData !== 'function') return;
  if (stage.data && stage.data.verdict === verdict) return;
  stage.setData({ verdict });
}

function syncSettlement(comp) {
  const d = comp.data;
  const settled = d.myOptionKey && Number(d.settleStatus) === 1;
  setStageVerdict(comp, settled ? (d.won ? 'win' : 'fail') : '');
}

const STEP_MS = 40;        // 「先摆到起点、下一拍再放开」的那一拍(与 playkit-qa 的 _popRow 同)
const OPT_IN_MS = 700;     // 原型 optIn .5s + 末行晚 .15s,留 50ms 收尾

function clearFx(comp) {
  clearTimeout(comp._spinTimer);
  if (comp._inT) { clearTimeout(comp._inT); comp._inT = null; }
  if (comp._popT) { clearTimeout(comp._popT); comp._popT = null; }
}
/** 选项入场(原型 optIn):先无过渡摆到起点,下一拍过渡回原位,走完摘掉类。减少动态时原样显示。 */
function playEntrance(comp) {
  if (comp.data.reducedMotion) return;
  if (comp._inT) clearTimeout(comp._inT);
  comp.setData({ optIn: 'pd--pre' });
  comp._inT = setTimeout(() => {
    comp.setData({ optIn: 'pd--in' });
    comp._inT = setTimeout(() => { comp._inT = null; comp.setData({ optIn: '' }); }, OPT_IN_MS);
  }, STEP_MS);
}
/** 选中那一下圆点弹一下(原型 .opt.sel i → pop2):popI 那一行先缩到 .6,下一拍带过冲放回。 */
function releaseDot(comp) {
  if (comp._popT) clearTimeout(comp._popT);
  if (!(comp.data.popI >= 0)) return;
  comp._popT = setTimeout(() => { comp._popT = null; if (comp.data.popI >= 0) comp.setData({ popI: -1 }); }, STEP_MS);
}

Component({
  behaviors: [reducedMotionBehavior, gkInline, gkAnswer],
  properties: {
    show: { type: Boolean, value: false },
    question: { type: String, value: '' },
    hint: { type: String, value: '' },
    options: { type: null, value: [] },   /* type:null:页面按点路径更新 playKit.kit.* 时 Array 型属性会被重置成 [](#298 / #314 / 守卫 sweep-1211);读的地方都过 toList */
    /* 当天第几点截止收注。★ 服务端只下发这一个时间字段(见 playkit-view.js 的 predict 分支),
       所以等待文案只能由它推。早先这里要的是原型那套 closeMode/closeDays(「第 N 天揭晓」),
       而我们的配置、校验、后端投影、pickPlayKit 一路产出的都是 closeAtHour ——
       没有一处产出 closeMode,于是玩家押完那行字永远是空的。 */
    closeAtHour: { type: Number, value: -1 },
    /* 什么时候由商家公布答案。原型「揭晓时间」就是这两个数(第几天 + 几点),
       存相对天数不存绝对时间戳 —— 模板会被复制、跨天复用。 */
    revealDays: { type: Number, value: -1 },
    revealHour: { type: Number, value: -1 },
    /* 揭晓三件套。答案由商家事后给,所以这三个是**押完之后**才会有值的:
       0 待揭晓 / 1 已揭晓 / 2 已作废(商家超时没给,平台不替他发奖)。 */
    settleStatus: { type: null, value: null },
    settledOption: { type: String, value: '' },
    won: { type: Boolean, value: false },
    myOptionKey: { type: String, value: '' },
    /* R11 g1 F1:今天这一轮已关(过了截止整点或已揭晓)且本人没选。服务端下发,
       此时只给「不选，继续」—— 一条线性路线不能停在「明天再来」上。 */
    closed: { type: Boolean, value: false },
    /* 本站有承接商家才说「由商家给出答案」。默认 true:老服务端不下发这个字段时口径不变 */
    shopAnswers: { type: Boolean, value: true },
    /* 第十一轮 g4:这一轮已经「不选，继续」过(服务端 predict.skipped)。不再邀请选,也不出「就选这个」 */
    skipped: { type: Boolean, value: false },
    failureSeq: { type: Number, value: 0 },
  },
  data: { full: false,
    center: 0, count: 0, skyCard: false,
    cards: [], picked: -1, committed: false, skipping: false, waitLabel: '',
    optIn: '',          // 选项入场的两拍:'pd--pre'(起点)→ 'pd--in'(过渡回原位)→ ''
    popI: -1,           // 刚选中、圆点正在弹的那一行
    // 派生:换个键名,别写回被 observer 监听的那几个属性
    revealKind: '', revealHead: '', revealText: '',
  },
  lifetimes: {
    attached() {
      const host = this.selectOwnerComponent && this.selectOwnerComponent();
      const full = !this.data.inline && !this.data.gkInl && !(host && host.data && (host.data.inline || host.data.carol));
      this.setData({ full, skyCard: full && this.renderer === 'skyline' });
    },
    ready() {
      const d = this.data;
      if (d.full && d.show) syncSettlement(this);
    },
    detached() { clearFx(this); } },
  pageLifetimes: {
    hide() { this._paused = true; clearTimeout(this._spinTimer); },
    show() { this._paused = false; this._spin(); },
  },
  observers: {
    failureSeq: function (value) {
      if (value === this._failureSeq) return;
      this._failureSeq = value;
      if (!value || this.data.myOptionKey || this.data.skipped) return;
      if (this.data.skipping) { this._pending = false; this.setData({ skipping: false }); return; }
      if (!this.data.committed) return;
      // 提交失败:撤回乐观的「已记下」,选项解锁重提
      this._pending = false;
      this.setData({ committed: false });
      this._paint();
    },
    myOptionKey() {
      if (this.data.full && this.data.show) syncSettlement(this);
    },
    'show, settleStatus, settledOption, won, shopAnswers': function (show) {
      if (!show) { setStageVerdict(this, ''); return; }
      // 字段写死成字面量:动态 setData 门禁核不出写了哪些顶层字段
      const reveal = revealOf(this.data);
      this.setData({
        revealKind: reveal.revealKind,
        revealHead: reveal.revealHead,
        revealText: reveal.revealText,
      });
      syncSettlement(this);
    },
    'show, options, closeAtHour, revealDays, revealHour, shopAnswers, myOptionKey': function (show) {
      if (!show) { this._failureSeq = 0; this._pending = false; this._entered = false; clearFx(this); return; }
      const d = this.data;
      // 第十二轮 k7 N1:服务端已记下本人选的那一项 ⇒ 屏上就是发出去的那个
      const mine = mineIndex(toList(d.options), d.myOptionKey);
      const waitLabel = waitLabelOf(d.closeAtHour, d.revealDays, d.revealHour, d.shopAnswers);
      if (mine >= 0 || d.skipped || d.closed && !d.skipping) this._pending = false;
      if (this._pending) return;
      const current = d.cards[d.picked];
      const picked = mine < 0 && !d.closed && !d.skipped && !d.committed && current
        ? mineIndex(toList(d.options), current.key) : mine;
      this.setData({ picked, committed: mine >= 0, skipping: false, waitLabel, popI: -1 });
      this._paint();
      // 这一屏刚打开:选项逐行入场一次(原型 optIn)。回执 / 配置再变不重播
      if (!this._entered) { this._entered = true; playEntrance(this); }
    },
  },
  methods: {
    onArcCancel() { this._origin = null; this._spin(); },
    onArcStart(e) {
      if (!this.data.full || this.data.count === 3 || this.data.committed || this.data.closed || this.data.skipped) return;
      this._origin = e.touches && e.touches[0];
      clearTimeout(this._spinTimer);
    },
    onArcEnd(e) {
      const start = this._origin, end = e.changedTouches && e.changedTouches[0], d = this.data;
      this._origin = null;
      if (!start || !end || d.committed || d.closed || d.skipped || !d.show) return;
      const dx = end.clientX - start.clientX;
      if (d.count > 1 && Math.abs(dx) > Math.max(24, Math.abs(end.clientY - start.clientY))) {
        const center = (d.center + (dx < 0 ? 1 : -1) + d.count) % d.count;
        this.setData({ center });
      }
      this._spin();
    },
    _spin() {
      clearTimeout(this._spinTimer);
      const d = this.data;
      if ((d.full && d.count === 3) || this._paused || !d.show || d.gkInl !== false || d.reducedMotion || d.closed || d.skipped
          || d.picked >= 0 || d.cards.length < 2) return;
      this._spinTimer = setTimeout(() => {
        this.setData({ center: (this.data.center + 1) % this.data.cards.length });
        this._spin();
      }, 1600);
    },
    _paint() {
      const d = this.data;
      const locked = d.committed || d.closed || d.skipped;
      this.setData({ cards: toList(d.options).map((o, i) => {
        const sel = d.picked === i;
        return {
          key: o.key || ('k' + i),
          label: o.label || ('选项 ' + (i + 1)),
          letter: String.fromCharCode(65 + i),
          meta: o.meta || '',
          sel,
          cls: sel ? 'opt--sel' : (locked ? 'opt--locked' : ''),   // opt--locked 只是个记号:原型押定之后其余选项不变淡
        };
      }), count: toList(d.options).length, center: d.picked >= 0 ? d.picked : 0 });
      this._spin();
    },

    onPick(e) {
      if (this.data.committed || this.data.closed || this.data.skipped) return;
      const i = Number(e.currentTarget.dataset.i);
      if (!toList(this.data.options)[i]) return;
      const again = this.data.picked === i;   // 原型重点已选的那一行:类没变,圆点不再弹
      if (again && this.data.gkInl === false) {
        this.setData({ picked: -1, popI: -1 });
        this._paint();
        return;
      }
      this.setData({ picked: i, popI: again || this.data.reducedMotion ? -1 : i });
      this._paint();
      releaseDot(this);
    },
    onCommit() {
      if (this._pending || this.data.skipped || this.data.myOptionKey) return;
      // 这一轮已关:不选，继续。服务端复核确实已关才记跳过,0 分、不发这一段的奖励
      if (this.data.closed && !this.data.myOptionKey) {
        if (this.data.skipping) return;
        this._pending = true;
        this.setData({ skipping: true });
        this.triggerEvent('skip', {});
        return;
      }
      if (this.data.committed || this.data.picked < 0 || !toList(this.data.options)[this.data.picked]) return;
      // 「做成了」= 押定这一下。它不可逆,给 medium
      this._pending = true;
      this.setData({ committed: true });
      this._paint();
      if (!this.data.full) stageWave(this, false);   // 原型 api.ok('已记下你的预测 …'):押定即起波
      const opt = toList(this.data.options)[this.data.picked] || {};
      this.triggerEvent('submit', { key: opt.key, index: this.data.picked });
    },
    // 「继续」与退出同一个出口:宿主收起玩法;故事流里已可继续就接着走
    onClose() { clearFx(this); setStageVerdict(this, ''); this.triggerEvent('close'); },
  },
});

/**
 * 揭晓那一块说什么。三种态分开说 —— 「等揭晓」和「这一轮作废了」
 * 对玩家是两件完全不同的事,合成一句「暂无结果」等于什么都没说。
 */
function revealOf(d) {
  const status = d.settleStatus;
  if (status === null || status === undefined || status === '') {
    return { revealKind: '', revealHead: '', revealText: '' };
  }
  if (Number(status) === 2) {
    return {
      revealKind: 'void', revealHead: '这一轮作废了',
      revealText: d.shopAnswers === false
        ? '这一轮没有公布答案。这一轮不发奖，你选的那一下不算数。'
        : '商家没有在期限内给出答案。这一轮不发奖，你选的那一下不算数。',
    };
  }
  if (Number(status) === 1) {
    const answer = pickLabel(toList(d.options), d.settledOption);
    const mine = pickLabel(toList(d.options), d.myOptionKey);
    return d.won
      ? { revealKind: 'won', revealHead: '猜中了', revealText: '答案是「' + answer + '」，你选的就是它。' }
      : { revealKind: 'lost', revealHead: '没猜中', revealText: '答案是「' + answer + '」，你选的是「' + mine + '」。' };
  }
  // 本站没有承接商家:没人会给答案,不许诺「等商家」
  if (d.shopAnswers === false) return { revealKind: '', revealHead: '', revealText: '' };
  return { revealKind: 'wait', revealHead: '等商家给答案', revealText: '答案给出来之后，这里会告诉你中没中。' };
}

/** key → 选项文案。找不到就把 key 原样回去,不编一个「未知选项」出来。 */
function pickLabel(options, key) {
  const hit = (options || []).filter((o) => o.key === key)[0];
  return (hit && hit.label) || String(key || '');
}

/** 什么时候截止、什么时候揭晓。拿不到可信的数就别编一个 —— 宁可不写。
    ⚠️ 两件事要分开说:closeAtHour 是**今天几点停止收注**(服务端按它拒收过点的注,
    下注按 playDay 记当天);revealDays/revealHour 是**商家答应什么时候公布答案**。
    原型的说法是「第 N 天揭晓,由商家给出答案」,这里把截止也说出来 ——
    少了截止那句,玩家不知道自己还能不能押。
    ⚠️ 只认真正的整点数字:Number(null) 与 Number('') 都是 0,会把一个空值说成 00:00。 */
function hourText(value) {
  const hour = typeof value === 'number' ? value : NaN;
  if (!Number.isInteger(hour) || hour < 0 || hour > 23) return '';
  return String(hour).padStart(2, '0') + ':00';
}

/** 第几天的说法。0 当天 / 1 明天 / 2 后天,再往后就报第几天 —— 「第 3 天」比「大后天」好数 */
function dayText(days) {
  if (days === 0) return '今天';
  if (days === 1) return '明天';
  if (days === 2) return '后天';
  return '第 ' + days + ' 天';
}

function waitLabelOf(closeAtHour, revealDays, revealHour, shopAnswers) {
  const close = hourText(closeAtHour);
  // 本站没有承接商家:只说截止,不承诺谁给答案
  if (shopAnswers === false) return close ? '今天 ' + close + ' 截止' : '';
  const reveal = hourText(revealHour);
  const days = typeof revealDays === 'number' && Number.isInteger(revealDays)
    && revealDays >= 0 && revealDays <= 30 ? revealDays : -1;

  const closeSay = close ? '今天 ' + close + ' 截止' : '';
  /* 这一句接在「已记下你的预测 · 」后面,照原型 due 的说法:「明天 15:00 公布」(业主 12-09 批:照原型,不再带截止那半句);
     拿不到可信的公布时间才退回说截止;都没有就是空串,那一行只说「已记下你的预测」(index.wxml)。 */
  if (days >= 0 && reveal) return dayText(days) + ' ' + reveal + ' 公布';
  if (closeSay) return closeSay + '，之后由商家给出答案';
  return '';
}
