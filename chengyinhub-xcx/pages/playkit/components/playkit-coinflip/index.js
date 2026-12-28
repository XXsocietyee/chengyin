// cy-playkit-coinflip · 抛硬币(逐块照抄原型 playkit.html 的 GAMES.coin)
//
// ★ 结果由服务端出,转动只是把它演出来。客户端的随机数玩家改得动,
// 而这个玩法的结果直接对应「谁请这一杯」。后端 FLIP_COIN 是幂等的:
// 重复提交返回第一次的结果,不重摇。
//
// 上下翻:绕横轴。抛硬币本来就是这么翻的,绕竖轴那是转陀螺。
// 2026-12-07 原型 dice3d.js → 正式:硬币画在画布上(utils/d20-renderer.js createCoinRenderer:48 边圆盘 +
// 滚花侧壁 + 两面「正 / 反」浮雕),翻 6–8 圈落到服务端给的那一面,落定那一刻(onDone)才报结果。
// 原来那枚 CSS 3D 硬币(两张 SVG 面 + 2.2s transition + 两组关键帧)整个退场;画布起不来时只出一枚静态银币。
// SPIN_MS 只给「没有画布」那条兜底用,与画布里的翻转时长同值(COIN_FLIP_MS)。
// 2026-12-07 kitsC(业主:与 HTML 原型一模一样,dice3d.js KIT.coin):台面 + 「正面还是反面？」大字 + 两行
// 「正面 · … / 反面 · …」+ 「抛硬币」按钮(点下去变「翻着…」,落定后收起);点硬币本身也抛。
// 材质跟外观走(画布读自己的墨色 / 底色 / 强调色);落定那一下硬币压扁回弹(thud)、大字从上方落下(pop)。
// 摇一摇照旧(传感器契约不动),按钮是主入口。
// 2026-12-08 kitsB(原型 games.js gameApi.ok + dice3d.js KIT.coin 的收尾):点下去轻震一下;落定只压扁回弹(原型 thud 的弹簧
// k 300 / c 11,utils/d20-renderer.js playThud 采样成 this.animate 关键帧)+ 大字落下,不震;520ms 后(减弱动态 120ms)才出结果行:点阵勾 + 「正面：…」+「继续」,
// 同一拍台面亮判定圈(stage.ring)。内嵌再过 750ms 收成「眉题 + 正面 / 反面 + 结果行」(utils/gk-result.js)。结果仍只来自服务端。

const SPIN_MS = 2200;

const { createCoinRenderer, PALETTE_FIELDS, playThud, slowMs } = require('../../utils/d20-renderer.js');
const skyStyle = require('../../utils/sky-style.js');
// 慢放(MOTION-GAMES):getApp().globalData.motionScale
const slow = (n) => (typeof slowMs === 'function' ? slowMs(n) : n);
const { createShakeDetector, holdAccelerometer } = require('../../utils/play-shake.js');
const reducedMotionBehavior = require('../../../../behaviors/reduced-motion.js');
const motion = require('../../../../utils/motion.js');
const gkResult = require('../../utils/gk-result.js');

const RESULT_MS = 520;      // 原型 KIT.coin:落定后 520ms 才 api.ok
const RESULT_MS_RM = 120;   // 减弱动态 120ms

/** 服务端可能给 'HEADS'/'heads'/'H'。归一到两个值,认不出就当没结果 —— 别猜。 */
function normalizeFace(raw) {
  const s = String(raw || '').trim().toUpperCase();
  if (s === 'HEADS' || s === 'H' || s === '正面') return 'HEADS';
  if (s === 'TAILS' || s === 'T' || s === '反面') return 'TAILS';
  return '';
}

const FLIP_WAIT_MS = 8000;  // L02-034

function setStageVerdict(comp, verdict) {
  const stage = comp && typeof comp.selectComponent === 'function' ? comp.selectComponent('#cy-play-stage') : null;
  if (!stage || typeof stage.setData !== 'function') return;
  if (stage.data && stage.data.verdict === verdict) return;
  stage.setData({ verdict });
}

Component({
  behaviors: [reducedMotionBehavior],
  properties: {
    show: { type: Boolean, value: false },
    kicker: { type: String, value: '抛一次，认结果' },
    headsLabel: { type: String, value: '正面' },
    headsAction: { type: String, value: '' },
    tailsLabel: { type: String, value: '反面' },
    tailsAction: { type: String, value: '' },
    // 服务端给的结果。页面在 FLIP_COIN 回来后设它;空 = 还没抛
    face: { type: String, value: '' },
  },
  data: {
    gkInl: false, full: false, guess: '',
    coinError: false,   // 画布起不来 → 静态银币兜底
    shown: '',          // 落定的那一面('HEADS' / 'TAILS'),静态兜底币面读它
    big: '正面还是反面？',
    lab: '',
    flipping: false,    // 点了「抛硬币」、结果还没落定:按钮读「翻着…」并锁住
    land: false,        // 落定那一拍:大字在起点,下一拍放开由过渡落下(不加关键帧)
    thud: false,        // 没有 this.animate 的基础库:硬币压扁一拍再由过渡弹回
    gres: null,         // 结果行(utils/gk-result.js):{ ok, t }
    gkWon: '',          // 内嵌收起后的那一句(正面 / 反面)
    gkFlash: false,
  },
  observers: {
    'show, headsLabel, headsAction, tailsLabel, tailsAction': function (show) {
      if (!show) {
        if (this.data.full) this.setData({ guess: '' });
        this._offShake();
        this._stop();
        this._stopFlipGuard();
        this._destroyCoin();
        this._stopResult();
        gkResult.reset(this);
        setStageVerdict(this, '');
        // L02-034: 请求没落地就收起，不能把这次抛留在锁上或画面上
        if (this.data.full || !normalizeFace(this.data.face)) this._dropFailedFlip();
        else this.setData({ flipping: false });
        return;
      }
      this._onShake();
      if (this._flipping || this.data.flipping || this._resT) return;
      const d = this.data;
      const lab = d.headsLabel + ' · ' + d.headsAction + '\n' + d.tailsLabel + ' · ' + d.tailsAction;
      if (!d.full && lab !== d.lab) this.setData({ lab });
      // L02-034
      const f = normalizeFace(d.face);
      if (this._mounting) return;
      if (d.full && !this._result) { this._mountCoin(); return; }
      if (f) { this.setData({ shown: f }); this._settle(f, true); }
      else this._dropFailedFlip();
      this._mountCoin();
    },
    face: function (face) {
      if (this._mounting || !this.data.show) return;
      if (this._flipping && !face) return;
      const requested = this._flipping;
      this._flipping = false;  // L02-034
      this._stopFlipGuard();
      const f = normalizeFace(face);
      if (!f) { this._result = ''; this._dropFailedFlip(); return; }
      if (this._result === f || this.data.flipping && !requested) return;
      if (!requested && this.data.full) return;
      if (!requested) {
        if (this._coin) this._coin.rest(f);
        this._settle(f, true);
        return;
      }
      this.setData({ big: '翻着…', lab: '', flipping: true });
      this._stop();
      if (this._coin) {
        // 画布在:翻到那一面,落定回调里再报结果;减少动态效果时直接摆好(回调同步回来)
        this._coinPending = f;
        try { this._coin.flip(f, !!this.data.reducedMotion); }
        catch (error) { this.onCoinCanvasError(); }
        return;
      }
      if (this.data.reducedMotion) { this._settle(f); return; }
      this._timer = setTimeout(() => this._settle(f), slow(SPIN_MS));
    },
  },
  lifetimes: {
    created() { this._mounting = true; },
    /* 摇一摇就抛:这一屏在原型里**一个按钮都没有**。
       ⚠️ 传感器要跟着显隐开关:一直开着的话玩家退出这一关之后走两步还在抛。 */
    attached() {
      this._mounting = false;
      const owner = this.selectOwnerComponent && this.selectOwnerComponent();
      if (owner && owner.data.inline) this.setData({ gkInl: true });
      if (owner && owner.data.kit && !owner.data.inline && !owner.data.carol) {
        this.setData({ full: true });
        this._dropFailedFlip();
      } else if (this.data.show && normalizeFace(this.data.face)) {
        this._settle(normalizeFace(this.data.face), true);
      }
      this._shake = createShakeDetector(() => this.onFlip());
    },
    ready() { this._coinMounted = true; this._mountCoin(); },
    detached() { this._coinMounted = false; this._destroyCoin(); this._stop(); this._offShake(); this._stopFlipGuard(); this._stopResult(); gkResult.clearTimers(this); },
  },
  pageLifetimes: {
    hide() { this._hidden = true; this._offShake(); this._destroyCoin(); },
    show() { this._hidden = false; this._onShake(); this._mountCoin(); },
  },
  methods: {
    _destroyCoin() {
      this._coinVersion = (this._coinVersion || 0) + 1;
      if (this._coin) this._coin.dispose(!this._coinMounted);
      this._coin = null;
      // 正在翻的那一下没等到落定:直接报结果,不让屏幕停在「翻着…」
      const f = this._coinPending;
      this._coinPending = '';
      if (f) this._settle(f, true);
    },
    /** 画布(#coinCanvas)在台面显示后才量得到;已有结果就摆好那一面,没有就正面朝人静止 */
    _mountCoin() {
      if (!this._coinMounted || this._coin || !this.data.show || this._hidden) return;
      const version = this._coinVersion = (this._coinVersion || 0) + 1;
      if (this.data.coinError) this.setData({ coinError: false });
      wx.nextTick(() => {
        const ink = skyStyle.palette(this);
        this.createSelectorQuery().select('#coinCanvas').fields(ink ? { node: true, size: true } : { node: true, size: true, computedStyle: PALETTE_FIELDS }).exec((res) => {
          if (version !== this._coinVersion || this._coin) return;
          const item = res && res[0];
          if (!item || !item.node || !item.width || !item.height) { this.onCoinCanvasError(); return; }
          try {
            const info = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
            this._coin = createCoinRenderer(item.node, item.width, item.height, info.pixelRatio, () => {
              const f = this._coinPending;
              this._coinPending = '';
              if (f) this._settle(f);
            }, () => this.onCoinCanvasError());
            this._coin.setPalette(this.data.full ? { color: '#e7eaee', borderTopColor: '#20242a' } : ink || item);
            const f = this.data.full ? this.data.shown : normalizeFace(this.data.face);
            if (f) this._coin.rest(f);
            else this._coin.idle();
          } catch (error) { this.onCoinCanvasError(); }
        });
      });
    },
    /** 画布坏了:落回静态银币;等落定的那一下立刻报出来 */
    onCoinCanvasError() {
      this._destroyCoin();
      if (!this.data.coinError) this.setData({ coinError: true });
    },
    _stop() {
      if (this._timer) { clearTimeout(this._timer); this._timer = null; }
      if (this._landTimer) { clearTimeout(this._landTimer); this._landTimer = null; }
    },
    /** 没拿到面:解开抛锁,画面回到「还没抛」,不留上一次的「翻着…」或结果字。 */
    _dropFailedFlip() {
      this._stop();
      this._coinPending = '';
      this._flipping = false;
      this._result = '';
      const d = this.data;
      const lab = d.headsLabel + ' · ' + d.headsAction + '\n' + d.tailsLabel + ' · ' + d.tailsAction;
      if (this._coin) this._coin.idle();
      this._stopResult();
      gkResult.reset(this);
      setStageVerdict(this, '');
      if (!d.shown && d.big === '正面还是反面？' && d.lab === lab && !d.flipping) return;
      this.setData({ shown: '', big: '正面还是反面？', lab, flipping: false });
    },
    _onShake() {
      if (this._hidden || !this.data.show) return;
      if (!this._shakeOn) {
        // f-play V3-04:共用传感器(play-shake holdAccelerometer),整屏盖在流上时只有最上面那份收读数
        const tick = (res) => { if (this._tick === tick && this._shakeOn && !this._hidden && this.data.show) this._shake(res); };
        this._tick = tick;
        this._release = holdAccelerometer(wx, tick);
        this._shakeOn = !!this._release;
      }
    },
    _offShake() {
      if (!this._shakeOn) return;
      this._shakeOn = false;
      const release = this._release;
      this._release = null; this._tick = null;
      if (release) release();
    },
    /** 抛。按钮、点硬币、摇一摇都走这里;原型一点下去就是「翻着…」 */
    onGuess(e) {
      const guess = normalizeFace(e.currentTarget.dataset.side);
      if (!guess || !this.data.show || this._hidden || this.data.flipping || this._result) return;
      this.setData({ guess });
    },
    onFlip() {
      if (this.data.full && !this.data.guess) return;
      if (this._result || this._flipping || this.data.flipping || !this.data.show || this._hidden) return;
      // 重入已有回执：玩家动手后才展示，不重发请求和落定事件。
      const prior = this.data.full && normalizeFace(this.data.face);
      if (prior) {
        if (this._coin) this._coin.rest(prior);
        this._settle(prior, true);
        return;
      }
      this._flipping = true;
      motion.haptic({ reducedMotion: this.data.reducedMotion, type: 'medium' });   // 原型 flip():vibrate(20) —— 点下去就震,落地不震
      this.setData({ big: '翻着…', lab: '', flipping: true });
      // L02-034:请求没回来 —— 解锁并回到「还没抛」,不把「翻着…」留在屏上
      this._stopFlipGuard();
      this._flipGuard = setTimeout(() => { this._flipGuard = null; if (!this._result) this._dropFailedFlip(); }, FLIP_WAIT_MS);
      this.triggerEvent('flip');
    },
    _stopFlipGuard() { if (this._flipGuard) { clearTimeout(this._flipGuard); this._flipGuard = null; } },

    _stopResult() { if (this._resT) { clearTimeout(this._resT); this._resT = null; } },
    _settle(f, quiet) {
      const d = this.data;
      const isH = f === 'HEADS';
      const label = isH ? d.headsLabel : d.tailsLabel;
      const action = isH ? d.headsAction : d.tailsAction;
      const line = action ? label + '：' + action : label;   // 原型 api.ok('正面：' + d.heads, '正面')
      this._result = f;
      // 原型落定:大字换成「正面 / 反面」,那两行说明在抛出去时已收起,按钮行撤掉;做什么写在随后的结果行里
      this.setData({ shown: f, big: label, lab: d.full ? action : '', flipping: false });
      this._stopResult();
      // 重开时已有结果 / 画布中途没了:不演,直接摆结果行
      if (quiet) { gkResult.ok(this, line, { silent: true, won: label }); setStageVerdict(this, 'win'); return; }
      this._land();
      this.triggerEvent('settled', { face: f });
      // 「做成了」那一下(触感 + 勾 + 判定圈)在落定之后一拍,不在点「抛」那一下 —— 点下去只是请求发出
      this._resT = setTimeout(() => {
        this._resT = null;
        if (this._result !== f || !this.data.show) return;
        gkResult.ok(this, line, { won: label });
        setStageVerdict(this, 'win');
        const stage = this.selectComponent('#cy-play-stage');
        if (stage && typeof stage.ring === 'function') stage.ring(false);
      }, this.data.reducedMotion ? RESULT_MS_RM : slow(RESULT_MS));
    },
    /** 原型 thud + d3-pop:硬币压扁再按弹簧回弹;大字先摆到起点(上方 20px、放大、透明),下一拍放开由 wxss 过渡落下 */
    _land() {
      if (this.data.reducedMotion) return;
      // 弹簧(原型 k 300 / c 11)由 d20-renderer 的 playThud 采样成 this.animate 关键帧(与骰子同一份);没有 this.animate 才走 thud 类那一下
      const sprung = !!this._coin && typeof playThud === 'function' && playThud(this, '#coinCanvas');
      this.setData({ land: true, thud: !sprung });
      clearTimeout(this._landTimer);
      this._landTimer = setTimeout(() => { this._landTimer = null; this.setData({ land: false, thud: false }); }, 50);
    },

    onClose() { this._offShake(); this._stopResult(); this._stopFlipGuard(); this._stop(); this._destroyCoin(); setStageVerdict(this, ''); this.triggerEvent('close'); },
  },
});
