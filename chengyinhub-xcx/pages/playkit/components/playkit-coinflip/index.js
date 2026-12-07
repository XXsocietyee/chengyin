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

const SPIN_MS = 2200;

const { createCoinRenderer, PALETTE_FIELDS } = require('../../utils/d20-renderer.js');
const { createShakeDetector, holdAccelerometer } = require('../../utils/play-shake.js');
const reducedMotionBehavior = require('../../../../behaviors/reduced-motion.js');
const motion = require('../../../../utils/motion.js');

/** 服务端可能给 'HEADS'/'heads'/'H'。归一到两个值,认不出就当没结果 —— 别猜。 */
function normalizeFace(raw) {
  const s = String(raw || '').trim().toUpperCase();
  if (s === 'HEADS' || s === 'H' || s === '正面') return 'HEADS';
  if (s === 'TAILS' || s === 'T' || s === '反面') return 'TAILS';
  return '';
}

const FLIP_WAIT_MS = 8000;  // L02-034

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
    coinError: false,   // 画布起不来 → 静态银币兜底
    shown: '',          // 落定的那一面('HEADS' / 'TAILS'),静态兜底币面读它
    big: '正面还是反面？',
    lab: '',
    flipping: false,    // 点了「抛硬币」、结果还没落定:按钮读「翻着…」并锁住
    land: false,        // 落定那一拍:硬币压扁、大字在起点,下一拍放开由过渡弹回(不加关键帧)
  },
  observers: {
    'show, headsLabel, headsAction, tailsLabel, tailsAction': function (show) {
      if (!show) {
        this._offShake();
        this._stop();
        this._stopFlipGuard();
        this._destroyCoin();
        // L02-034: 请求没落地就收起，不能把这次抛留在锁上或画面上
        if (!normalizeFace(this.data.face)) this._dropFailedFlip();
        return;
      }
      this._flipping = false;
      this._result = '';
      this._onShake();
      const d = this.data;
      const lab = d.headsLabel + ' · ' + d.headsAction + '\n' + d.tailsLabel + ' · ' + d.tailsAction;
      if (lab !== d.lab) this.setData({ lab });
      // L02-034
      const f = normalizeFace(d.face);
      if (f) { this.setData({ shown: f }); this._settle(f, true); }
      else this._dropFailedFlip();
      this._mountCoin();
    },
    face: function (face) {
      this._flipping = false;  // L02-034
      this._stopFlipGuard();
      const f = normalizeFace(face);
      if (!f) { this._result = ''; this._dropFailedFlip(); return; }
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
      this._timer = setTimeout(() => this._settle(f), SPIN_MS);
    },
  },
  lifetimes: {
    /* 摇一摇就抛:这一屏在原型里**一个按钮都没有**。
       ⚠️ 传感器要跟着显隐开关:一直开着的话玩家退出这一关之后走两步还在抛。 */
    attached() { this._shake = createShakeDetector(() => this.onFlip()); },
    ready() { this._coinMounted = true; this._mountCoin(); },
    detached() { this._coinMounted = false; this._destroyCoin(); this._stop(); this._offShake(); this._stopFlipGuard(); },
  },
  pageLifetimes: {
    hide() { this._hidden = true; this._offShake(); this._destroyCoin(); },
    show() { this._hidden = false; this._onShake(); this._mountCoin(); },
  },
  methods: {
    _destroyCoin() {
      this._coinVersion = (this._coinVersion || 0) + 1;
      if (this._coin) this._coin.dispose();
      this._coin = null;
      // 正在翻的那一下没等到落定:直接报结果,不让屏幕停在「翻着…」
      const f = this._coinPending;
      this._coinPending = '';
      if (f) this._settle(f, true);
    },
    /** 画布(#coinCanvas)在台面显示后才量得到;已有结果就摆好那一面,没有就慢慢自转 */
    _mountCoin() {
      if (!this._coinMounted || this._coin || !this.data.show || this._hidden) return;
      const version = this._coinVersion = (this._coinVersion || 0) + 1;
      if (this.data.coinError) this.setData({ coinError: false });
      wx.nextTick(() => {
        this.createSelectorQuery().select('#coinCanvas').fields({ node: true, size: true, computedStyle: PALETTE_FIELDS }).exec((res) => {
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
            this._coin.setPalette(item);
            const f = normalizeFace(this.data.face);
            if (f) this._coin.rest(f);
            else this._coin.idle(this.data.reducedMotion);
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
      this._flipping = false;
      this._result = '';
      const d = this.data;
      const lab = d.headsLabel + ' · ' + d.headsAction + '\n' + d.tailsLabel + ' · ' + d.tailsAction;
      if (this._coin) this._coin.idle(this.data.reducedMotion);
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
    onFlip() {
      if (this._result || this._flipping) return;
      this._flipping = true;
      this.setData({ big: '翻着…', lab: '', flipping: true });
      // L02-034:请求没回来 —— 解锁并回到「还没抛」,不把「翻着…」留在屏上
      this._stopFlipGuard();
      this._flipGuard = setTimeout(() => { this._flipGuard = null; if (!this._result) this._dropFailedFlip(); }, FLIP_WAIT_MS);
      this.triggerEvent('flip');
    },
    _stopFlipGuard() { if (this._flipGuard) { clearTimeout(this._flipGuard); this._flipGuard = null; } },

    _settle(f, quiet) {
      const d = this.data;
      const isH = f === 'HEADS';
      this._result = f;
      this.setData({
        shown: f,
        big: isH ? d.headsLabel : d.tailsLabel,
        lab: isH ? d.headsAction : d.tailsAction,
        flipping: false,
      });
      if (quiet) return;
      // 「做成了」落在结果落面这一刻,不在点「抛」那一下 —— 点下去只是请求发出
      motion.haptic({ reducedMotion: this.data.reducedMotion, type: 'medium' });
      this._land();
      this.triggerEvent('settled', { face: f });
    },
    /** 原型 thud + d3-pop:先摆到起点(压扁 / 大字在上方),下一拍放开,由 wxss 的 transform / opacity 过渡弹回 */
    _land() {
      if (this.data.reducedMotion) return;
      this.setData({ land: true });
      clearTimeout(this._landTimer);
      this._landTimer = setTimeout(() => { this._landTimer = null; this.setData({ land: false }); }, 50);
    },

    onClose() { this._stop(); this._destroyCoin(); this.triggerEvent('close'); },
  },
});
