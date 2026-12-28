// cy-playkit-journey-check · R14 旅程检定一屏(掷 → 结果 → 结算)
//
// 数据源不是 playKit:入口在 encounter 视图的 allowedActions(含 'check'),
// 题面在 enc.check,判定与文案走 /api/play/check/{roll,reroll,settle}。
// 这一屏只画服务端给的东西,不自己判成败、不自己编文案:
//   · roll 回执有骰子 / 达成值 / DC / success —— 先出结果;
//   · settle 回执才有 text / failCostLabel —— 结算后才出文案。
// ★ 失败也推进:结算后照常可以退出,这一屏不拦节点完成(产品口径)。
const reducedMotionBehavior = require('../../../../behaviors/reduced-motion.js');
const replayMotionBehavior = require('../../behaviors/replay-motion.js');
const motion = require('../../../../utils/motion.js');
const judgeHaptic = require('../../utils/judge-haptic.js');
const { createD20Renderer, PALETTE_FIELDS, playThud, slowMs, noAnim } = require('../../utils/d20-renderer.js');
const skyStyle = require('../../utils/sky-style.js');
/* 类数组归一(与 utils/to-list.js 同一份;本组件在单测沙箱里的 require 只放行几个模块) */
function toList(v) { if (Array.isArray(v)) return v; if (!v || typeof v !== 'object') return []; return Object.keys(v).filter((k) => /^\d+$/.test(k)).map(Number).sort((a, b) => a - b).map((k) => v[k]); }
// 慢放(MOTION-GAMES):getApp().globalData.motionScale
const slow = (n) => (typeof slowMs === 'function' ? slowMs(n) : n);


/** 重掷条件:掷过、没结算、没重掷过,且幸运还有剩。回执里 luck 缺省时不猜。 */
function canReroll(receipt) {
  if (!receipt || receipt.settled || receipt.rerolled) return false;
  if (receipt.r5) return receipt.canReroll === true && receipt.rerollRemaining > 0 && !receipt.pending;
  return Number(receipt.luck) > 0;
}

/* 2026-10-23 主人定稿(城瘾 D20 与盲品试玩原型):三档检定也用「D20 加值」那颗三维二十面骰,
   按住摇骰蓄力、松手掷出;难度线随点数涨,过线变绿、差一点变红;天然 20 镀金,天然 1 只是演出。
   成败永远照回执,这里只演。 */
const HOLD_FULL_MS = 1400;
/* 2026-12-07 kitsC(原型 dice3d.js d20Game):落定后停一拍再收口 —— 成功、或失败但没幸运可花时自动结算(原型 720ms,减少动态 120ms);
   失败还有幸运时给「用 1 点幸运值重掷 / 接受结果」。结算仍是同一个 settle 事件,判定照旧在服务端。 */
const SETTLE_BEAT_MS = 720;
const SETTLE_BEAT_RM_MS = 120;
const LAND_MS = 50;
/** 难度条:1–20 的位置(百分比)。加值把达成值推过 20 时贴满,不出界 */
function trackPct(n) { return Math.max(0, Math.min(100, (Number(n) - 1) / 19 * 100)); }
/** 过线 / 差几点 —— 结果屏那一行,算法出口供单测 */
function marginText(receipt) {
  if (!receipt || receipt.detailsHidden || receipt.total == null || receipt.dc == null) return '';
  const diff = Number(receipt.total) - Number(receipt.dc);
  return diff > 0 ? '过线 ' + diff + ' 点' : diff === 0 ? '正好过线' : '差 ' + (-diff) + ' 点';   // 第十二轮 k8:点数正好等于难度读「正好过线」,不写「过线 0 点」
}
/** 天然 20 / 天然 1 那一行(原型 d3-nat):成败照回执,只有回执的成败与点数比较相反时才补一句「直接成功 / 直接失败」 */
function natTag(receipt) {
  if (!receipt) return '';
  const known = receipt.total != null && receipt.dc != null, over = known && Number(receipt.total) >= Number(receipt.dc);
  if (receipt.nat === 'CRIT') return known && receipt.success && !over ? '天然 20 · 不看点数，直接成功' : '天然 20';
  if (receipt.nat === 'FUMBLE') return known && !receipt.success && over ? '天然 1 · 手滑了，直接失败' : '天然 1 · 手滑了';
  return '';
}
/** 结果屏的判定行(原型 d3-verdict):大成功 / 大失败 / 过线 n 点 / 正好过线 / 差 n 点 */
function verdictLine(receipt) {
  if (!receipt) return '';
  if (receipt.nat === 'CRIT' && receipt.success) return '大成功';
  if (receipt.nat === 'FUMBLE' && !receipt.success) return '大失败';
  return marginText(receipt) || (receipt.success ? '过线了' : '没过线');
}
/* 2026-12-08 kitsB(原型 dice3d.js d20Game finish → api.ok):结算后那张收起来的卡 ——
   眉标下面一行「D20 21」/「D20 失败」,结果行一句「检定成功，过线 9 点」/「失败了，但故事继续」。
   成败只读回执的 success,点数只读回执的 total / dc;这里不判,只把服务端的结论写成原型那句话。 */
function wonTag(receipt) {
  if (!receipt || !receipt.settled || receipt.detailsHidden) return '';
  if (!receipt.success) return 'D20 失败';
  return receipt.total == null ? 'D20' : 'D20 ' + receipt.total;
}
function doneLine(receipt) {
  if (!receipt || !receipt.settled) return '';
  if (receipt.success) {
    if (receipt.nat === 'CRIT') return '天然 20，大成功！';
    const margin = marginText(receipt);
    return margin && Number(receipt.total) >= Number(receipt.dc) ? '检定成功，' + margin : '检定成功';
  }
  return receipt.nat === 'FUMBLE' ? '天然 1。失败了，但故事继续' : '失败了，但故事继续';
}
/** 算式那一行的各项(原型 d3-line「骰面 r + 属性 b = t ≥ DC n」):回执明细里带符号的值拆成「运算符 + 绝对值」,
 *  负的写「 − 」。只是换写法:每一项、每个数都是服务端明细里的,不在这里算。 */
function lineRows(receipt) {
  const rows = receipt && Array.isArray(receipt.breakdownRows) ? receipt.breakdownRows : [];
  return rows.map((row, i) => {
    const value = String(row.value == null ? '' : row.value);
    const numeric = /^[+\-−]?\d/.test(value);
    const head = row.label === '骰子' ? '骰面 ' : (i ? (/^[\-−]/.test(value) ? ' − ' : ' + ') : '') + row.label + ' ';
    return { k: i, head, value: numeric ? value.replace(/^[+\-−]/, '') : value };
  });
}
/* 原型 dice3d.css d3-shudder(.5s cubic-bezier(.3,.6,.3,1)):天然 1 落定时骰子左右哆嗦一下。不加 @keyframes,走 this.animate */
const FLASH_MS = 225;   // 原型 gkFlash .9s 的 25% 处是峰值,之后退掉(与 utils/gk-result.js 同值)
const SHUDDER_MS = 500;
const SHUDDER_EASE = 'cubic-bezier(.3,.6,.3,1)';
const SHUDDER = [
  { offset: 0, translateX: 0, rotate: 0, ease: SHUDDER_EASE },
  { offset: .2, translateX: -7, rotate: -2, ease: SHUDDER_EASE },
  { offset: .45, translateX: 6, rotate: 1.6, ease: SHUDDER_EASE },
  { offset: .7, translateX: -3, rotate: -.8, ease: SHUDDER_EASE },
  { offset: 1, translateX: 0, rotate: 0 },
];

Component({
  behaviors: [reducedMotionBehavior, replayMotionBehavior],
  properties: {
    unknown: { type: Boolean, value: false },
    show: { type: Boolean, value: false },
    loading: { type: Boolean, value: false },
    // 内嵌卡的题目(原型 .gk__t = 这一站的名字「翻过这道矮墙？」);整屏那份不画
    title: { type: String, value: '' },
    skill: { type: String, value: '' },
    tier: { type: String, value: '' },
    mods: { type: null, value: [] },        // 题面条件修正:[{label,value,held}]
    advantage: { type: Boolean, value: false },
    disadvantage: { type: Boolean, value: false },
    receipt: { type: Object, value: null },  // checkReceiptView() 的产物;没掷时 null
    r5: { type: Boolean, value: false },
    allowedActions: { type: null, value: [] },   /* type:null:父页面经点路径 setData 写进来,Array 型会被重置成 [] / 以 {0:…} 进来(#298 / #314);observer 里归一成数组 */
    disabledReason: { type: String, value: '' },
    /* 2026-12-08 kitsB:故事流里那一份(pages/play/index.wxml 的 .chfull__kit 里)给 true —— 台面据此画原型 .gk--inline 卡框;
       页面底部那份整屏检定不给,照旧铺满。两份是同一个组件,自己分不出来,只能由挂的地方说。 */
    inline: { type: Boolean, value: false },
    outcomeRules: { type: Object, value: null },
    couponIssued: { type: Boolean, value: false },
    medal: { type: null, value: null },
  },
  data: {
    rollVisible: true,
    settleVisible: true,
    rerollVisible: false,
    natTag: '',
    landed: true,       // 骰子停稳之前不读数:点数、过线与否都等它落地
    holding: false,
    rolling: false,     // 掷出去了、回执还没到:按钮读「骰子在转…」
    rerolling: false,   // 重掷请求在路上:旧结果先收起
    settling: false,    // 停一拍自动结算 / 结算请求在路上:不出按钮
    land: false,        // 落定那一拍(骰子压扁、点数在起点),下一拍放开由过渡弹回
    verdictLine: '',
    flash: false,       // 内嵌收卡那一下的绿圈(原型 gkFlash):挂上即亮,下一拍摘掉由过渡退
    modRows: [], receiptMods: [],   // 真机 Q107c:加值行的带位次副本
    lineRows: [],       // 算式行的各项(lineRows)
    won: '',            // 结算后卡里那行「D20 21」/「D20 失败」(原型 gk-won__a);没结算 = ''
    doneLine: '',       // 结算后的那一句(原型 api.ok 的 msg)
    cmp: ' ≥ ',
    trackFill: 0,
    trackDc: 0,
    dieError: false,
  },
  observers: {
    mods(v) { this.setData({ modRows: toList(v).map((m, _k) => Object.assign({}, m, { _k })) }); },   // 真机 Q107c:画面用带位次 _k 的副本(wx:key="_k")
    'r5, allowedActions': function (r5, allowedActions) {
      this.setData({ rollVisible: !r5 || toList(allowedActions).includes('ROLL_CHECK'),
        settleVisible: !r5 || toList(allowedActions).includes('SUBMIT_CHECK') });
    },
    // 请求失败(没有新回执、loading 落下):放开按钮让玩家再掷;骰子自己最多转 8 秒就停
    loading: function (loading) {
      if (loading) return;
      // 重掷 / 结算请求失败(回执没变):把按钮还给玩家
      if (this.data.rerolling || (this.data.settling && !this._settleTimer)) {
        const r = this.data.receipt;
        if (!r || !r.settled) this.setData({ rerolling: false, settling: false });
      }
      if (!this._rolling || this.data.receipt) return;
      clearTimeout(this._rollReset);
      this._rollReset = setTimeout(() => { if (!this.data.receipt && !this.data.loading) { this._rolling = false; this.setData({ rolling: false }); } }, 300);
    },
    'show, receipt, outcomeRules, couponIssued, medal': function (show, receipt) {
      this._syncOutcome(show, receipt);
    },
    'show, tier, receipt': function (show, tier, receipt) {
      if (!show) { this.onHoldCancel(); const armed = !!this._settleTimer; this._clearSettleBeat(); if (armed) this.setData({ settling: false }); return; }
      const r = receipt || null;
      /* 重掷要重播骰子。判据是「上一次也是没结算的掷」—— 那种情况 wx:elif 分支不切换、
         骰子个数不变,节点全部复用,jc-die 与 .72s/.82s 的错峰读数一条都不播。
         首次从题面进结果屏时分支真的切了、节点是新建的,不走这里,否则会多摘一帧。 */
      const prev = this._seenReceipt;
      if (r && !r.settled && prev && !prev.settled && r !== prev) this.replayMotion();
      const fresh = !!r && !r.settled && r !== prev && !(prev && prev.dice && r.dice && prev.dice.join() === r.dice.join() && prev.rerolled === r.rerolled);
      this._seenReceipt = r;
      if (r !== prev) { this._clearSettleBeat(); }
      this.setData({
        rerollVisible: !!r && !r.success && !r.detailsHidden && canReroll(r),
        natTag: natTag(r),
        verdictLine: verdictLine(r),
        lineRows: lineRows(r),
        receiptMods: (r && Array.isArray(r.mods) ? r.mods : []).map((m, _k) => Object.assign({}, m, { _k })),
        won: wonTag(r),
        doneLine: doneLine(r),
        cmp: r && r.total != null && r.dc != null && Number(r.total) < Number(r.dc) ? ' < ' : ' ≥ ',
        trackFill: r ? trackPct(r.total) : 0,
        trackDc: r ? trackPct(r.dc) : 0,
      });
      if (r !== prev && (this.data.rolling || this.data.rerolling || this.data.settling)) this.setData({ rolling: false, rerolling: false, settling: false });
      // 结算回执刚到(原型 api.ok 的 ditherWave):卡框外亮一圈判定圈。重进页面看到的旧结算不亮;整屏那份没有卡框,台面自己不画
      if (r && r.settled && prev && !prev.settled) { judgeHaptic.ok(this); this._ring(); this._flash(); }   // 原型 finish():成败都是 api.ok 的 [15,40,25]
      if (r && (r.settled || r.detailsHidden)) { this._destroyDie(); this.setData({ landed: true }); return; }   // 画布随 wx:if 卸掉,渲染器跟着停
      this._syncDie(r, fresh);
      this._armSettleBeat();
    },
  },
  lifetimes: {
    attached() {
      const owner = this.selectOwnerComponent && this.selectOwnerComponent();
      const d = owner && owner.data || {};
      const page = owner && owner.selectOwnerComponent && owner.selectOwnerComponent();
      const host = d.lookClass != null ? d : page && page.data || {};
      const full = !this.data.inline && !d.inline && !d.carol && !host.carol;
      const look = host.lookClass || '';
      const baseLook = !look || (/\blook--stardust\b/.test(look) && !/\blook-palette--(?!default\b)/.test(look));
      this.setData({ full, baseLook });
    },
    ready() { this._syncOutcome(this.data.show, this.data.receipt); this._dieMounted = true; this._mountDie(); },
    detached() {
      this._dieMounted = false;
      clearTimeout(this._rollReset); this._rollReset = null;
      clearTimeout(this._landTimer); this._landTimer = null;
      clearTimeout(this._settleTimer); this._settleTimer = null;
      clearTimeout(this._flashTimer); this._flashTimer = null;
      this._stopHold(); this._destroyDie();
    },
  },
  pageLifetimes: {
    hide() { this.onHoldCancel(); },
  },
  methods: {
    onRecover() { if (!this.data.loading) this.triggerEvent('action', { action: 'recover' }); },
    _canReroll: canReroll,     // 纯算法出口,供单测
    _marginText: marginText,
    _wonTag: wonTag,
    _lineRows: lineRows,
    _doneLine: doneLine,
    _ring() {
      const stage = typeof this.selectComponent === 'function' ? this.selectComponent('#cy-play-stage') : null;
      if (stage && typeof stage.ring === 'function') stage.ring(false);
    },
    _syncOutcome(show, receipt) {
      const stage = typeof this.selectComponent === 'function' ? this.selectComponent('#cy-play-stage') : null;
      if (!stage || typeof stage.setData !== 'function') return;
      const r = receipt || null;
      const verdict = show && r && r.settled && !r.pending && typeof r.success === 'boolean' ? (r.success ? 'win' : 'fail') : '';
      if ((stage.data || {}).verdict !== verdict) stage.setData({ verdict });
    },
    /** 内嵌收卡:整张卡外闪一圈绿(原型 gkFlash .9s,25% 处到峰值);减少动态不闪 */
    _flash() {
      if (!this.data.inline || this.data.reducedMotion) return;
      this.setData({ flash: true });
      clearTimeout(this._flashTimer);
      this._flashTimer = setTimeout(() => { this._flashTimer = null; this.setData({ flash: false }); }, FLASH_MS);
    },
    /** 天然 1:骰子哆嗦一下(原型 .d3-stage.is-fumble .d3-cv);播完把内联样式清掉,不挡下一次落定的压扁回弹 */
    _shudder() {
      if (noAnim(this)) return;
      try {
        this.animate('#jcCanvas', SHUDDER, SHUDDER_MS, () => {
          this.clearAnimation('#jcCanvas', () => {});
        });
      } catch (error) { /* 动不了就不动:只是演出 */ }
    },

    /* ---------- 三维骰子 ---------- */
    _dieCount(r) { return r && Array.isArray(r.dice) && r.dice.length === 2 ? 2 : ((this.data.advantage || this.data.disadvantage) && !r ? 2 : 1); },
    _destroyDie() { this._dieVersion = (this._dieVersion || 0) + 1; if (this._die) this._die.dispose(); this._die = null; this._dieN = 0; },
    _mountDie() {
      if (!this._dieMounted || !this.data.show || this.data.receipt && this.data.receipt.detailsHidden) return;
      const r = this.data.receipt, count = this._dieCount(r);
      if (this._die && this._dieN === count) return;
      this._destroyDie();
      const version = this._dieVersion;
      wx.nextTick(() => {
        const ink = skyStyle.palette(this, true);
        this.createSelectorQuery().select('#jcCanvas').fields(ink ? { node: true, size: true } : { node: true, size: true, computedStyle: PALETTE_FIELDS }).exec((res) => {
          if (version !== this._dieVersion) return;
          const item = res && res[0];
          if (!item || !item.node || !item.width || !item.height) { this.setData({ dieError: true, landed: true }); return; }
          try {
            const info = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
            this._die = createD20Renderer(item.node, item.width, item.height, count, info.pixelRatio, () => this._onLanded(), () => this.setData({ dieError: true, landed: true }));
            this._dieN = count;
            if (this._die.setPalette) this._die.setPalette(ink || item);
            if (r && r.dice && r.dice.length === count) { this._die.settle(r.dice, r.kept, true); this._die.setGold(r.nat === 'CRIT'); }
          } catch (error) { this.setData({ dieError: true, landed: true }); }
        });
      });
    },
    /** 新回执:转着的骰子落到权威点数;重进页面 / 已结算直接摆好,不重演 */
    _syncDie(r, fresh) {
      if (!r) { this.setData({ landed: true }); this._mountDie(); return; }
      if (!this._die || this._dieN !== this._dieCount(r)) { this.setData({ landed: true }); this._mountDie(); return; }
      const animate = fresh && this._rolling && !this.data.reducedMotion;
      this._rolling = false;
      try {
        if (animate) { this.setData({ landed: false }); this._die.settle(r.dice, r.kept, false); }
        else { this._die.settle(r.dice, r.kept, true); this._die.setGold(r.nat === 'CRIT'); this.setData({ landed: true }); }
      } catch (error) { this.setData({ dieError: true, landed: true }); }
    },
    _onLanded() {
      const r = this.data.receipt;
      if (this._die && r) this._die.setGold(r.nat === 'CRIT');
      const fresh = !this.data.landed && r;
      // 落地不震(原型震在掷出去那一下);只有「没过线、还能花幸运值重掷」时一下重的(原型 dice3d.js:340 vibrate(40))
      if (fresh && !r.success && canReroll(r)) motion.haptic({ reducedMotion: this.data.reducedMotion, type: 'heavy' });
      this.setData({ landed: true });
      if (fresh && !this.data.reducedMotion) {
        if (r.nat === 'FUMBLE') this._shudder();   // 原型:哆嗦的关键帧盖住压扁回弹,天然 1 只哆嗦
        else if (!playThud(this, '#jcCanvas')) {
          // 原型 thud:弹簧(k 300 / c 11)由 d20-renderer 采样成 this.animate 关键帧;老基础库没有 this.animate 才走这条 ——
          // 先摆到起点,下一拍放开,由 wxss 的 transform 过渡弹回
          this.setData({ land: true });
          clearTimeout(this._landTimer);
          this._landTimer = setTimeout(() => { this._landTimer = null; this.setData({ land: false }); }, LAND_MS);
        }
      }
      this._armSettleBeat();
    },
    /** 落定后停一拍自动结算:还没结算、不在等判、没得重掷、允许结算时才排;重进页面的旧回执同样适用(那一下本来就该结算) */
    _armSettleBeat() {
      const r = this.data.receipt;
      if (this._settleTimer || !r || r.settled || r.pending || r.detailsHidden || !this.data.landed || this.data.rerollVisible
        || !this.data.settleVisible || this.data.unknown || this.data.rerolling) return;
      if (!this.data.settling) this.setData({ settling: true });
      this._settleTimer = setTimeout(() => {
        const before = this.data.receipt;
        this._settleSent = false;
        this.onSettle();
        this._settleTimer = null;
        // 没发出去(加载中 / 权限变了):把「接受结果」还给玩家
        if (!this.data.loading && this.data.receipt === before && !this._settleSent) this.setData({ settling: false });
        this._settleSent = false;
      }, this.data.reducedMotion ? SETTLE_BEAT_RM_MS : slow(SETTLE_BEAT_MS));
    },
    _clearSettleBeat() {
      if (this._settleTimer) { clearTimeout(this._settleTimer); this._settleTimer = null; }
    },

    /* ---------- 按住摇骰 ---------- */
    _canRoll() { return this.data.show && !this.data.unknown && !this.data.loading && !this.data.receipt && !this._rolling && !(this.data.r5 && !toList(this.data.allowedActions).includes('ROLL_CHECK')); },
    onHoldStart() {
      if (!this._canRoll() || this._holdTimer) return;
      this._holdAt = Date.now();
      motion.haptic({ reducedMotion: this.data.reducedMotion, type: 'light' });   // 原型 pointerdown vibrate(8):按下去就有一下轻的
      // L02-165: 蓄力条由 holding 上的 CSS 过渡画(wxss .jc__charge.is-on,1.4s 线性),按住期间不再每 60ms 发一次
      this.setData({ holding: true });
      this._holdTimer = setInterval(() => {
        const level = Math.min(1, (Date.now() - this._holdAt) / slow(HOLD_FULL_MS));
        if (this._die) this._die.charge(level, this.data.reducedMotion);
      }, 60);
    },
    _stopHold() { if (this._holdTimer) clearInterval(this._holdTimer); this._holdTimer = null; this._holdAt = 0; },
    onHoldCancel() {
      if (!this._holdTimer) return;
      this._stopHold();
      this.setData({ holding: false });
      if (this._die) this._die.charge(0, this.data.reducedMotion);
    },
    onHoldEnd() {
      if (!this._holdAt) return;
      this._stopHold();
      this.setData({ holding: false });
      this._released = Date.now();     // 紧跟着的那次 tap 不再重复掷
      this._throw();
    },

    /** 掷 / 重掷 / 结算收口成一个事件:页面按 detail.action 分派,与 kitaction 同一手法 */
    onRoll() {
      // 读屏 / 轻点:没按住也能掷;刚松手的那次 tap 是同一下,不算第二掷
      if (this._released && Date.now() - this._released < 500) return;
      this._throw();
    },
    _throw() {
      if (!this._canRoll()) return;
      this._rolling = true;
      this.setData({ rolling: true });
      if (this._die) this._die.roll(this.data.reducedMotion);
      motion.haptic({ reducedMotion: this.data.reducedMotion, type: 'medium' });
      this.triggerEvent('action', { action: 'roll' });
    },
    onReroll() {
      if (!this.data.show || !this.data.receipt || this.data.receipt.settled || this.data.receipt.pending || this.data.unknown || this.data.loading || this.data.rerolling || this.data.settling || !this.data.rerollVisible) return;
      this._rolling = true;
      this.setData({ rerolling: true });
      if (this._die) this._die.roll(this.data.reducedMotion);
      motion.haptic({ reducedMotion: this.data.reducedMotion, type: 'medium' });
      this.triggerEvent('action', { action: 'reroll' });
    },
    onSettle() {
      if (this.data.rerolling || (this.data.settling && !this._settleTimer)) return;
      if (this.data.unknown || this.data.loading || !this.data.receipt || this.data.receipt.settled || this.data.receipt.pending) return;
      if (this.data.r5 && !toList(this.data.allowedActions).includes('SUBMIT_CHECK')) return;
      this._clearSettleBeat();
      this._settleSent = true;   // 接受结果这一下不震:触感在结算回执落下时(原型 finish → api.ok)
      this.setData({ settling: true });
      this.triggerEvent('action', { action: 'settle' });
    },
    onClose() { this.onHoldCancel(); this.triggerEvent('close'); },
  },
});
