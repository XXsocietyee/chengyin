// cy-playkit-classify · 分类题(施工文档 R3 · 证据板)
//
// ★ 答案(answer:itemId → binId)不在客户端:服务端只下发分类箱与卡片,判定在服务端。
//   组件只报「每张卡被放进了哪个箱」;全部分完之前按钮不可用,并写清还差几条。
//
// 判定回来只有整体对错(服务端没开逐张字段):判错不逐张标红(整列红等于假装知道是哪张错了),
// 只出整体提示条并允许继续改;整体通过才逐条变绿 + 行尾「对」。

const reducedMotionBehavior = require('../../../../behaviors/reduced-motion.js');
const gkInline = require('../../utils/gk-inline.js');   // 这一局是不是嵌在故事流里(gkInl):本组件没有 inline 属性,读分发器的
const gkResult = require('../../utils/gk-result.js');
const { toList } = require('../../utils/kit-list.js');
/** 原型 gameApi.ok:判对 750ms 后内嵌卡收起(games.js setTimeout(…, 750)) */
const WON_MS = 750;

/** items → 本地行。bin 是玩家选的分类箱 id,空串 = 还没分。 */
function paint(items) {
  return toList(items).map((it, i) => ({
    id: it.id || ('i' + i),
    label: it.label || '',
    bin: '',
  }));
}

/** 已经分好的条数。 */
function placedCount(rows) {
  return (rows || []).filter((r) => !!r.bin).length;
}

/* 2026-10-23 主人定稿(城瘾 排序连线分类试玩原型):一次一张卡摞在中间,点下面的分类卡片飞进去,
   分类里多一条小标签、数字加一;点小标签拿回来重放。 */
/** 牌堆:还没分的按原顺序,最上面那张在前;最多摞三张 */
function stackOf(rows) {
  return (rows || []).map((r, i) => Object.assign({ i }, r)).filter((r) => !r.bin).slice(0, 3);
}
/** 分类箱:每箱放进了哪几条 */
function binView(bins, rows) {
  return toList(bins).map((b, bi) => {
    const id = b.id || ('b' + bi);
    const chips = (rows || []).map((r, i) => ({ i, label: r.label, bin: r.bin })).filter((r) => r.bin === id);
    return { id, label: b.label || '', count: chips.length, chips };
  });
}

/** 全部分完才让提交:少一张服务端会整条打回「每张卡片都要放进一个分类」。 */
function canSubmit(placed, total) {
  return total > 0 && placed >= total;
}

const { holdSubmit, releaseSubmit } = require('../../utils/submit-hold.js');
const { startCooldown, clearCooldown } = require('../../utils/mistake-cooldown.js');

Component({
  behaviors: [reducedMotionBehavior, gkInline],
  properties: {
    show: { type: Boolean, value: false },
    prompt: { type: String, value: '' },
    bins: { type: Array, value: [] },
    items: { type: Array, value: [] },
    attempts: { type: Number, value: 0 },
    passed: { type: Boolean, value: false },
    lastCorrect: { type: Boolean, value: false },
    mistakeCooldownSec: { type: Number, value: 0 },
  },
  data: {
    total: 0,
    placed: 0,
    verdict: '',          // '' 未判 / 'ok' 通过 / 'no' 判错
    stack: [],
    binRows: [],
    binCount: 0,        // WXML 不读 .length:分类箱几列看它
    cardPre: false,       // 下一张落进来之前的起点(原型 dropIn);下一拍放开
    fbFade: false,        // 判错那句 2.2s 后淡掉(原型 api.bad)
    won: false,           // 内嵌判对后收起(原型 gk-won):只留眉标、「分类全对」和结果块
    cooldownLeft: 0,
    cooldownPct: 0,
  },
  observers: {
    'show, items, bins': function (show, items, bins) {
      if (!show) { this._configSignature = ''; this._clearWon(); if (this.data.won) this.setData({ won: false }); return; }
      // 服务端回流会把同值的题面数组再赋一遍:题面没变就不重置台面(与停表 / typein 的签名同口径)
      const signature = JSON.stringify([items, bins]);
      if (signature === this._configSignature) return;
      this._configSignature = signature;
      this._clearWon();
      if (this.data.won) this.setData({ won: false });
      const rows = paint(items);
      // 逐条归属只喂逻辑(牌堆 / 分类箱由它派生),不直接渲染:放实例字段,不进 data
      this._rows = rows;
      this.setData({ total: rows.length, placed: 0, verdict: '', fbFade: false, cardPre: false, stack: stackOf(rows), binRows: binView(this.data.bins, rows), binCount: toList(this.data.bins).length });
      const stage = this.selectComponent('#cy-play-stage');
      if (stage) stage.begin();
    },
    'attempts, passed, lastCorrect': function (attempts, passed) {
      releaseSubmit(this);
      if (!(attempts > 0)) return;
      const verdict = passed ? 'ok' : 'no';
      const fresh = verdict !== this.data.verdict;
      if (fresh || this.data.fbFade) this.setData({ verdict, fbFade: false });
      clearTimeout(this._fadeT);
      if (!passed) gkResult.fadeBad(this, 'no');   // 原型 api.bad:2.2s 淡、2.7s 收
      // 判错整块抖一下(原型 .phone.shake);不逐条标红 —— 服务端只给整体对错
      if (!passed) {
        gkResult.judge(this, true);
        startCooldown(this, this.data.mistakeCooldownSec);
        // 原型 classify:分错了整副牌收回、从第一张重新分(cur = 0,put 清空);箱子上的数不清(原型 em 计数不归零,这里随小标签一起清)
        if (this._submitted && !this.data.finished) {
          const rows = (this._rows || []).map((r) => Object.assign({}, r, { bin: '' }));
          this._rows = rows;
          this.setData({ placed: 0, stack: stackOf(rows), binRows: binView(this.data.bins, rows) });
        }
      } else {
        clearCooldown(this);
        if (this.data.cooldownLeft) this.setData({ cooldownLeft: 0, cooldownPct: 0 });
        // 判对:台面画一次彩色点阵波 + 彩虹圈(原型 api.ok → ditherWave);只在刚交完这一次画
        if (fresh && this._submitted) { gkResult.judge(this, false); }
        this._armWon(fresh && !!this._submitted && !this.data.reducedMotion);
      }
    },
  },
  // L02-157 / L02-159: 卸载时清掉守卫与演出定时器
  lifetimes: { detached() { clearTimeout(this._dropT); clearTimeout(this._fadeT); clearCooldown(this); releaseSubmit(this); this._clearWon(); } },
  methods: {
    _clearWon() { if (this._wonT) { clearTimeout(this._wonT); this._wonT = null; } },
    /** 判对后收起:刚交完的这一次等 750ms(原型),重进旧视图 / 减少动态直接收 */
    _armWon(wait) {
      if (this.data.won || this._wonT) return;
      if (!wait) { this.setData({ won: true }); return; }
      this._wonT = setTimeout(() => { this._wonT = null; if (this.data.verdict === 'ok') this.setData({ won: true }); }, WON_MS);
    },
    _paint: paint,              // 纯算法出口,供单测
    _canSubmit: canSubmit,

    /** 点分类箱:把牌堆最上面那张放进去(data-i 缺省时取最上面那张) */
    onDropTop(e) {
      const top = this.data.stack[0];
      if (!top) return;
      const b = e.currentTarget.dataset.b;
      this.onPickBin({ currentTarget: { dataset: { i: top.i, b } } });
      // 原型 classify next():最后一张放下就判,不另按「分好了」(冷却中交不出去时按钮还在,兜底)
      if (canSubmit(this.data.placed, this.data.total)) { this.onSubmit(); return; }
      // 下一张从上面落进来(原型 .cls__item.in dropIn):先摆在起点,下一拍放开让过渡走完
      if (!this.data.reducedMotion && this.data.stack[0]) {
        this.setData({ cardPre: true });
        clearTimeout(this._dropT);
        this._dropT = setTimeout(() => this.setData({ cardPre: false }), 30);
      }
    },
    /** 点分类箱里的小标签:拿回牌堆 */
    onTakeBack(e) {
      // L02-157: 过了就不再挪
      if (this.data.passed) return;
      const i = Number(e.currentTarget.dataset.i);
      if (!(i >= 0) || i >= (this._rows || []).length) return;
      const rows = (this._rows || []).map((r, at) => (at === i ? Object.assign({}, r, { bin: '' }) : r));
      this._rows = rows;
      clearTimeout(this._fadeT);
      this.setData({ placed: placedCount(rows), verdict: '', fbFade: false, stack: stackOf(rows), binRows: binView(this.data.bins, rows), binCount: toList(this.data.bins).length });
    },

    onPickBin(e) {
      if (this.data.passed) return;
      const i = Number(e.currentTarget.dataset.i);
      const bin = e.currentTarget.dataset.b || '';
      if (i < 0 || i >= (this._rows || []).length || !bin) return;
      const rows = (this._rows || []).map((r, at) => (at === i ? Object.assign({}, r, { bin: bin }) : r));
      // 改过了就是新的一版:上一次的判定标记撤掉
      this._rows = rows;
      clearTimeout(this._fadeT);
      this.setData({ placed: placedCount(rows), verdict: '', fbFade: false, stack: stackOf(rows), binRows: binView(this.data.bins, rows), binCount: toList(this.data.bins).length });
    },

    onSubmit() {
      if (this.data.passed || this.data.cooldownLeft > 0 || !canSubmit(this.data.placed, this.data.total) || !holdSubmit(this)) return;
      // ★ 只报放法,不报对错 —— 对错在服务端
      const placement = {};
      (this._rows || []).forEach((r) => { if (r.bin) placement[r.id] = r.bin; });
      this._submitted = true;
      this.triggerEvent('submit', { placement: placement });
    },
    onClose() { this._configSignature = ''; this.triggerEvent('close'); },
  },
});
