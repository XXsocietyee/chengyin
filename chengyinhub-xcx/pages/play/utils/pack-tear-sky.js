'use strict';
// 自由探索卡包「拖拽撕开」的 Skyline 路径(sky-d,2026-12-20)。
// WebView 照旧:bindtouchstart / catchtouchmove / bindtouchend → onPackTouch* → _applyTear 每 ~33ms setData 两条内联 style。
// Skyline:手势组件在 UI 线程识别,worklet 回调里写共享变量,applyAnimatedStyle 的 updater 跟着重算 —— 拖动过程零 setData;
//   逻辑层只在 起手(BEGIN)/ 咬住(>4%)/ 松手(END/CANCELLED)三处经 runOnJS 回来一次。
// 文档:https://developers.weixin.qq.com/miniprogram/dev/framework/runtime/skyline/gesture.html
//   「手势组件直接在 UI 线程响应，避免了传递到 JS 线程带来的延迟」;pan state 0 触屏 → 1 判定生效 → 2 移动 → 3 松手 / 4 取消;
//   「手势组件仅在 Skyline 渲染模式下才能使用」「手势组件为虚组件，不会进行布局」「仅能含有一个直接子节点」
//       https://developers.weixin.qq.com/miniprogram/dev/framework/runtime/skyline/worklet.html
//   shared / applyAnimatedStyle / timing;「Page method 必须通过 this.methodName.bind(this) 访问」(runOnJS);
//   「节点移除时，相关的 animatedStyle 会自动释放」;clearAnimatedStyle「样式并不会重置，只是解除了依赖关系」
//       https://developers.weixin.qq.com/miniprogram/dev/api/ui/worklet/animation/worklet.Easing.html(Easing.bezier)
// 画面与 _applyTear 逐值相同:封口条 translate(p·5rpx, p·-0.18rpx) rotate(p·0.05deg)、前 30% 不褪;撕口 / 齿边反向 translateX((p−100)·4.24rpx)。
// 封口条的拖动位移挂在外包一层 .fx-pack__rip 上,不挂封口条本身:clearAnimatedStyle 不清样式,
//   挂在封口条上的话,弹回后再点开(tap 四拍)那条 fxRip 关键帧要和残留样式抢 transform。
const motion = require('../../../utils/motion.js');

const W = typeof wx !== 'undefined' && wx.worklet ? wx.worklet : null;
const runOnJS = W ? W.runOnJS : null;

/** 封口条:与 _applyTear 同式;rpx 先按窗宽换成 px(k = 窗宽 / 750) */
function sealUpdater(p, k) {
  return () => {
    'worklet';
    const v = p.value;
    return {
      transform: 'translate(' + (v * 5 * k).toFixed(2) + 'px,' + (v * -0.18 * k).toFixed(2) + 'px) rotate(' + (v * 0.05).toFixed(2) + 'deg)',
      opacity: v < 30 ? 1 : 1 - (v - 30) / 70,
    };
  };
}
// r17-L20(c4 P2-3):撕口与齿边反向平移(index.wxss .fx-pack__mouth 注释),与 _applyTear 的内联 style 同值;不再动 width
// 自检:不用 translate 百分比(Skyline 未验证),与封口条同口径 424rpx × k 换 px
function mouthUpdater(p, k, d = 1) {
  return () => {
    'worklet';
    return { transform: 'translateX(' + d * (p.value - 100) * 4.24 * k + 'px)' };
  };
}
const teethUpdater = (p, k) => mouthUpdater(p, k, -1);   // 齿边与撕口反向等距

/** cfg = index.js 的 { maxPx: TEAR_MAX_PX, donePct: TEAR_DONE_PCT, snap: TEAR_SNAP }(常量留在 index.js,锁测试读那里) */
function methods(cfg) {
  const maxPx = cfg.maxPx, donePct = cfg.donePct, snap = cfg.snap;
  return {
    /** pan-gesture-handler worklet:ongesture(UI 线程)。x0 = 按下点;起手前的那一小段也算进撕口,同 WebView 从 touchstart 起算 */
    onPackPan(e) {
      'worklet';
      const s = e.state;
      if (!this._tearP) return;
      if (s === 0) { this._tearX0.value = e.absoluteX; return; }
      if (s === 1 || s === 2) {
        if (s === 1) {
          if (this._tearX0.value < 0) this._tearX0.value = e.absoluteX - e.deltaX;
          runOnJS(this._packPanBegin.bind(this))();
        }
        const p = Math.max(0, Math.min(100, (e.absoluteX - this._tearX0.value) / maxPx * 100));
        this._tearRaw.value = p;
        if (this._tearArm.value === 1) {
          this._tearP.value = p;
          if (p > 4 && this._tearGrab.value === 0) { this._tearGrab.value = 1; runOnJS(this._packPanGrab.bind(this))(); }
        }
        return;
      }
      if (s === 3 || s === 4) {
        this._tearX0.value = -1;
        runOnJS(this._packPanEnd.bind(this))(this._tearRaw.value, s === 4);
      }
    },
    /** onLoad 后、_skyBoot 之后:建共享变量。WebView 不建 ⇒ onPackPan 直接返回(WebView 下手势组件也不会回调) */
    _packSkyInit() {
      if (!this._sky || this._tearP) return;
      this._tearP = W.shared(0); this._tearRaw = W.shared(0); this._tearX0 = W.shared(-1);
      this._tearArm = W.shared(0); this._tearGrab = W.shared(0);
    },
    /** 起手:守卫与 onPackTouchStart 同一条;放行后挂撕口节点(tearPct > 0 同时是 openPack 的重入守卫),落定后绑两条 animatedStyle */
    _packPanBegin() {
      if (!this._tearP || this._tearBlocked()) return;
      this._tearSkyOn = true;
      this._tearGrab.value = 0;
      this._tearArm.value = 1;
      this.setData({ tearPct: 0.1 }, () => {
        if (!this._tearSkyOn || this._playDisposed) return;
        const win = (wx.getWindowInfo && wx.getWindowInfo()) || {};
        const k = (win.windowWidth || 375) / 750;
        this.clearAnimatedStyle('.fx-pack__rip', []);
        getApp().globalData.bindTo(this, 'page-pack-tear-sky', '.fx-pack__rip', sealUpdater(this._tearP, k));
        getApp().globalData.bindTo(this, 'page-pack-tear-sky', '.fx-pack__mouth', mouthUpdater(this._tearP, k));
        getApp().globalData.bindTo(this, 'page-pack-tear-sky', '.fx-pack__teeth', teethUpdater(this._tearP, k));
      });
    },
    _packPanGrab() {
      if (!this._tearSkyOn || this.data.packGrab) return;
      this.setData({ packGrab: true });
      motion.haptic({ type: 'light', reducedMotion: this.data.reducedMotion });    // 咬住封口的那一下
    },
    /** 松手 / 系统取消:与 onPackTouchEnd 同一套分支;补完 / 弹回改由 timing 在 UI 线程走 TEAR_SNAP(bezier(0,0,.58,1) = .is-snap 的 CSS ease-out) */
    _packPanEnd(pct, cancelled) {
      if (!this._tearSkyOn) return;
      this._tearSkyOn = false;
      this._tearArm.value = 0;
      if (!(pct > 0)) {
        this._tearP.value = 0;
        this.setData({ packGrab: false, tearPct: 0 });
        return;
      }
      this._dragMoved = true;                  // 同一根手指抬起会再触发 bindtap,吞掉它
      this._packTimers = this._packTimers || [];
      this._packTimers.push(setTimeout(() => { this._dragMoved = false; }, 350));
      const done = !cancelled && pct >= donePct;
      this._tearP.value = W.timing(done ? 100 : 0, { duration: snap, easing: W.Easing.bezier(0, 0, 0.58, 1) });
      if (done) {
        this.setData({ packSnap: true, packTorn: true, tearPct: 100 });
        this._packTimers.push(setTimeout(() => this._finishTearAndDeal(90), snap));
      } else {
        this.setData({ packSnap: true, packGrab: false });
        this._packTimers.push(setTimeout(() => this.setData({ packSnap: false, tearPct: 0 }), snap + 60));
      }
    },
    /** _resetPackFx(onHide 半路清场)调用:共享变量归零,撕口节点随 tearPct:0 卸掉,绑定自动释放 */
    _packSkyReset() {
      this._tearSkyOn = false;
      if (this._tearP) { this._tearArm.value = 0; this._tearP.value = 0; }
    },
  };
}

module.exports = { methods, sealUpdater, mouthUpdater, teethUpdater };
