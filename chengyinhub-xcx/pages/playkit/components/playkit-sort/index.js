// cy-playkit-sort · 排序题(施工文档 R3 · 证据板)
//
// ★ 答案(answerOrder)不在客户端:服务端只下发**打乱顺序**的 items,判定也在服务端。
//   组件只做两件事:让玩家把顺序排出来、把 order 交上去。前端判对错的话,
//   抓个包就能直接看到答案,这一题当场作废。
//
// 判定回来只有**整体对错**(服务端有意不给逐位置对错 —— 逐位提示配合可重排
// 等于把答案一格格试出来)。所以判错**不逐行标红**,只出一条整体提示条并允许继续重排;
// 整体通过才逐行变绿(那意味着每一位都对)。

const reducedMotionBehavior = require('../../../../behaviors/reduced-motion.js');
const gkResult = require('../../utils/gk-result.js');
const { startCooldown, clearCooldown } = require('../../utils/mistake-cooldown.js');
const { toList } = require('../../utils/kit-list.js');

/** items → 本地行。就三个字段 —— 对错由 wxml 按 verdict 上色,别把答案状态混进来。 */
function paint(items) {
  return toList(items).map((it, i) => ({
    id: it.id || ('i' + i),
    label: it.label || '',
    img: it.img || '',
  }));
}

/** 把第 from 行搬到第 to 格。越界/原地返回原数组引用,调用方据此不再 setData。 */
function moveRow(list, from, to) {
  const rows = list || [];
  if (from === to || from < 0 || to < 0 || from >= rows.length || to >= rows.length) return rows;
  const next = rows.slice();
  const [one] = next.splice(from, 1);
  next.splice(to, 0, one);
  return next;
}

/** 通过时交上去的那份顺序,按题面签名记在模块里:倒计时等后续玩法会把本组件整个卸载再挂回来,
 *  实例字段跟着丢,回来就又画成出题时的乱序却标着「排好了」(实走 A14)。 */
const passedOrders = {};
/** 原型 gameApi.ok:判对 750ms 后内嵌卡收起(games.js setTimeout(…, 750)) */
const WON_MS = 750;

/** 有东西可排才能提交:空列表 = 配置还没来,按钮亮着也没东西可交。 */
function canSubmit(rows) {
  return (rows || []).length > 0;
}

Component({
  behaviors: [reducedMotionBehavior],
  properties: {
    inline: { type: Boolean, value: false },   // 故事流里就地玩:过了之后往下走用故事流自己的「继续故事」,本屏不再出第二个「继续」
    show: { type: Boolean, value: false },
    prompt: { type: String, value: '' },
    items: { type: Array, value: [] },
    lastOrder: { type: Array, value: [] },
    attempts: { type: Number, value: 0 },
    passed: { type: Boolean, value: false },
    finished: { type: Boolean, value: false },
    lastCorrect: { type: Boolean, value: false },
    failureSeq: { type: Number, value: 0 },
    mistakeCooldownSec: { type: Number, value: 0 },
  },
  data: {
    // ⚠️ 派生行换键名(rows),别写回被监听的 items —— 那会自触发死循环(见 playkit-observer-selfloop)
    rows: [],
    lastIdx: -1,        // rows 末行下标:WXML 不读 .length(↓ 按钮末行置灰、提交按钮可用都看它)
    verdict: '',        // '' 未判 / 'ok' 通过 / 'no' 判错
    submitting: false,
    cooldownLeft: 0,
    cooldownPct: 0,
    fbFade: false,      // 判错那句 2.2s 后淡掉(原型 api.bad)
    won: false,         // 内嵌判对后收起(原型 gk-won):只留眉标、「排序全对」和结果块
  },
  observers: {
    failureSeq: function (value) {
      if (!value || this.data.passed || this.data.finished || !this.data.submitting) return;
      this.setData({ submitting: false });
    },
    'show, items': function (show, items) {
      if (!show) { this._configSignature = ''; this._clearWon(); if (this.data.submitting || this.data.won) this.setData({ submitting: false, won: false }); return; }
      // 服务端回流会把同值的题面数组再赋一遍:题面没变就不重置台面(与停表 / typein 的签名同口径)
      const signature = JSON.stringify(items);
      if (signature === this._configSignature) return;
      this._configSignature = signature;
      // 排对过就按服务端的上一次提交顺序摆(重进页面也在);本机缓存只兜底同一会话里服务端还没回来的那一下
      const serverOrder = (this.data.lastOrder || []).length ? this.data.lastOrder : null;
      const kept = this.data.passed && (serverOrder || passedOrders[signature]);
      const rows = kept ? kept.map((id) => paint(items).find((r) => r.id === id)).filter(Boolean) : paint(items);
      this._clearWon();
      // 一打开就是排对过的旧视图:直接是收起的样子,不等 750ms
      this.setData({ rows, lastIdx: rows.length - 1, verdict: kept ? 'ok' : '', submitting: false, won: !!kept });
      const stage = this.selectComponent('#cy-play-stage');
      if (stage) stage.begin();
    },
    // 回执来了才画对错。attempts 为 0 说明这一次是刚打开的旧视图,不是刚判完
    'attempts, passed, lastCorrect': function (attempts, passed) {
      if (!(attempts > 0)) return;
      const verdict = passed ? 'ok' : 'no';
      if (passed && this._configSignature && this._submittedOrder) passedOrders[this._configSignature] = this._submittedOrder;
      const fresh = verdict !== this.data.verdict || this.data.submitting;
      if (fresh || this.data.fbFade) this.setData({ verdict, submitting: false, fbFade: false });
      clearTimeout(this._fadeT);
      // 原型 api.bad:那句话 2.2s 后淡掉;次数用完那句要留着
      if (!passed && !this.data.finished) gkResult.fadeBad(this, 'no');   // 原型 api.bad:2.2s 淡、2.7s 收
      // 判错整列抖一下(原型 .phone.shake);不逐行标红 —— 服务端只给整体对错
      if (!passed) {
        gkResult.judge(this, true);
        if (!this.data.finished) startCooldown(this, this.data.mistakeCooldownSec);
      } else {
        clearCooldown(this);
        if (this.data.cooldownLeft) this.setData({ cooldownLeft: 0, cooldownPct: 0 });
        // 判对:台面画一次彩色点阵波 + 彩虹圈(原型 api.ok → ditherWave);重进已通过的旧视图不再画
        if (fresh && this._submittedOrder) { gkResult.judge(this, false); }
        this._armWon(fresh && !!this._submittedOrder && !this.data.reducedMotion);
      }
    },
  },
  lifetimes: { detached() { clearCooldown(this); clearTimeout(this._fadeT); this._clearWon(); } },
  methods: {
    _moveRow: moveRow,
    _clearWon() { if (this._wonT) { clearTimeout(this._wonT); this._wonT = null; } },
    /** 判对后收起:刚交完的这一次等 750ms(原型),重进旧视图 / 减少动态直接收 */
    _armWon(wait) {
      if (this.data.won || this._wonT) return;
      if (!wait) { this.setData({ won: true }); return; }
      this._wonT = setTimeout(() => { this._wonT = null; if (this.data.verdict === 'ok') this.setData({ won: true }); }, WON_MS);
    },

    /** 2026-12-07 原型 → 正式(业主规则「按钮,不要滑动」,原型胜出):每行右侧 ↑ / ↓ 两个按钮,
     *  点一下和上 / 下一行对调。去掉了按住拖动与「先点一行再点另一行」对调 —— 一个手势都不留。 */
    onMove(e) {
      if (this.data.verdict === 'ok' || this.data.finished) return;   // 过了就别再动;判错还要重排再交
      const ds = (e && e.currentTarget && e.currentTarget.dataset) || {};
      const i = Number(ds.i);
      const to = i + (ds.d === 'up' ? -1 : 1);
      const rows = moveRow(this.data.rows, i, to);
      if (rows === this.data.rows) return;
      clearTimeout(this._fadeT);
      this.setData({ rows, verdict: '', fbFade: false });
    },

    onSubmit() {
      // 已通过 / 已结束 / 在途提交均不再交:防止连点烧次数或撞「已结束」
      if (!canSubmit(this.data.rows) || this.data.verdict === 'ok' || this.data.passed || this.data.finished || this.data.submitting || this.data.cooldownLeft > 0) return;
      this.setData({ submitting: true });
      // ★ 只报顺序,不报对错 —— 对错在服务端
      this._submittedOrder = this.data.rows.map((r) => r.id);
      this.triggerEvent('submit', { order: this._submittedOrder });
    },
    onClose() { this._configSignature = ''; this.triggerEvent('close'); },
  },
});
