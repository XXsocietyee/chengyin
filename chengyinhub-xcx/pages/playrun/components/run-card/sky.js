/* 纪念卡转起来（Skyline）。手势和弹簧都在 UI 线程，数值与 turn.wxs 相同。
 * 写法照 pages/play/utils/pack-tear-sky.js：pan 手势组件 + 共享变量 + applyAnimatedStyle。 */
const W = typeof wx !== 'undefined' && wx.worklet ? wx.worklet : null;
const runOnJS = W ? W.runOnJS : null;
const SPRING = { stiffness: 90, damping: 13, mass: 1 };

function face(ry, rx, add) {
  return () => {
    'worklet';
    const a = ry.value + add;
    return { transform: 'perspective(1100px) rotateX(' + rx.value.toFixed(2) + 'deg) rotateY(' + a.toFixed(2) + 'deg)', opacity: Math.cos(a * Math.PI / 180) >= 0 ? 1 : 0 };
  };
}
const ok = (c) => !!(W && c && c.renderer === 'skyline' && typeof c.applyAnimatedStyle === 'function');

const methods = {
  _skyBind() {
    if (!this._ry) {
      this._ry = W.shared(0); this._rx = W.shared(0); this._to = W.shared(0);
      this._k = W.shared(1); this._still = W.shared(0); this._lean = W.shared(0);
      this.applyAnimatedStyle('.rc__front', face(this._ry, this._rx, 0));
      this.applyAnimatedStyle('.rc__back', face(this._ry, this._rx, 180));
    }
    this._k.value = this.data.fit.scale || 1;
  },
  _skyArm(kind) {
    this._skyBind();
    this._to.value = 0; this._rx.value = 0; this._toJs = 0;
    this._still.value = kind === 'still' ? 1 : 0;
    if (kind === 'still') { this._ry.value = 0; this.onLanded(); return; }
    this._ry.value = -540;
    this._ry.value = W.spring(0, SPRING, runOnJS(this.onLanded.bind(this)));
    this._skyTilt(this.data.tilt);   // 卡出来以前就拿歪着的，进场就带着这个角度
  },
  /* 倾斜：目标到了用一小段时间靠过去；手指按着时不动，松手再回到这个角度 */
  _skyTilt(v) {
    if (!this._sky || !this._ry) return;
    const y = this.data.reduced ? 0 : Number(String(v || '').split(',')[1]) || 0;
    const to = Math.max(-1, Math.min(1, y)) * -7;
    this._lean.value = to;
    if (!this._down) this._rx.value = W.timing(to, { duration: 600, easing: W.Easing.out(W.Easing.quad) });
  },
  _skyDown() { this._down = true; this.onTouched(); },
  _skyHint() {
    const half = { duration: 550, easing: W.Easing.inOut(W.Easing.quad) };
    const to = this._toJs || 0;
    this._ry.value = W.sequence(W.timing(to + 15, half), W.timing(to, half));
  },
  _skyDrop(to) { this._down = false; this._toJs = to; this._dragAt = Date.now(); this.onTurn({ tap: false }); this._skyFace(to); },
  _skyFace(target) {
    const back = Math.abs(Math.round(target / 180)) % 2 === 1;
    if (back !== this.data.back) this.onFace({ back });
  },
  onPan(e) {
    'worklet';
    if (!this._ry) return;
    if (e.state === 1) { W.cancelAnimation(this._ry); runOnJS(this._skyDown.bind(this))(); }
    if (e.state === 1 || e.state === 2) {
      this._ry.value += e.deltaX / this._k.value * 0.6;
      this._rx.value += e.deltaY / this._k.value * -0.03;
      return;
    }
    if (e.state !== 3 && e.state !== 4) return;
    const v = e.state === 3 ? (e.velocityX || 0) / this._k.value * 0.6 : 0;
    const to = Math.round((this._ry.value + v * 0.35) / 180) * 180;
    this._to.value = to;
    if (this._still.value) { this._ry.value = to; this._rx.value = 0; } else {
      this._ry.value = W.spring(to, { stiffness: 90, damping: 13, mass: 1, velocity: v });
      this._rx.value = W.timing(this._lean.value, { duration: 260 });
    }
    runOnJS(this._skyDrop.bind(this))(to);
  },
  /* 轻点走普通 bindtap（和卡包那处一样），刚拖完的那一下吞掉 */
  _skyTap() {
    if (!this._ry || Date.now() - (this._dragAt || 0) < 350) return;
    const to = (this._toJs || 0) + 180;
    this._toJs = to;
    this._to.value = to;
    this._ry.value = this._still.value ? to : W.spring(to, SPRING);
    this.onTouched();
    this.onTurn({ tap: true });
    this._skyFace(to);
  },
};

module.exports = { ok, face, behavior: Behavior({ methods }) };
