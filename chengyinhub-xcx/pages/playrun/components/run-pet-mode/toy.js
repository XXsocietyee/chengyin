/* 托盘里的球和饼干跟着手指走。Skyline：手势在渲染线程直接挪，普通触摸只报给逻辑层；别处照旧 setData。
   挪的是外面那层 rm__toy，球自己的 transform 留给示范和按下的样子。手势还没认出来的那一小段，用普通触摸的位置。 */
const S = require('../run-pet/sky.js'), W = typeof wx !== 'undefined' && wx.worklet ? wx.worklet : null, runOnJS = W ? W.runOnJS : null;
const BIG = 1.12, HOME = 260, CUT = 60;
/* i：0 球 1 饼干 2 幸运星；who 现在拿着哪个 */
const KIND = ['ball', 'ck', 'star'];
const move = (who, x, y, k, i) => () => { 'worklet'; const me = who.value.i === i; return { transform: me ? 'translate3d(' + x.value + 'px,' + y.value + 'px,0) scale(' + k.value + ')' : 'none' }; };
const methods = {
  /** 拿起来：马上大一点。回 false 就是走 setData 那条路 */
  toyDown(kind, p) {
    if (!S.on(this)) return false;
    if (!this._who) { this._who = S.shared({ i: -1, on: 0, x: 0, y: 0 }); this._tx = S.shared(0); this._ty = S.shared(0); this._tk = S.shared(1); }
    this._pan = false; this._tx.value = this._ty.value = 0; this._tk.value = BIG; this._who.value = { i: KIND.indexOf(kind), on: 1, x: p.x, y: p.y };
    KIND.forEach((q, i) => { if (this._tied >> i & 1 || i === 2 && !this.data.star) return; this._tied |= 1 << i; S.tie(this, '.rm__toy.is-' + q, move, this._who, this._tx, this._ty, this._tk, i); });
    return true;
  },
  toyMove(x, y) { if (!this._pan) { this._tx.value = x; this._ty.value = y; } },
  /** 放手：滑回托盘 */
  toyUp() { if (!this._who) return; const o = { duration: HOME }, w = this._who.value; this._who.value = { i: w.i, on: 0, x: 0, y: 0 }; const go = (v, to) => { v.value = wx.worklet.timing(to, o); }; go(this._tx, 0); go(this._ty, 0); go(this._tk, 1); },
  onToyPan(e) {
    'worklet';
    if (!this._who || !this._who.value.on) return;
    if (e.state === 1 || e.state === 2) {
      if (e.state === 1) runOnJS(this._panOn.bind(this))();
      this._tx.value = e.absoluteX - this._who.value.x; this._ty.value = e.absoluteY - this._who.value.y;
    } else if (e.state > 2) runOnJS(this._panOff.bind(this))(e.absoluteX, e.absoluteY, e.velocityX, e.velocityY);
  },
  _panOn() { this._pan = true; },
  /* 手势认出来时系统可能把普通触摸收走（touchcancel）：那就由手势接着，直到它说放手 */
  toyCut(e) { const d = this.drag; if (!d || !this._who || !this._who.value.on) return false; d.cut = 1; this.k.after(CUT, () => { if (this.drag === d && !this._pan) this.dragUp(e, 1); }); return true; },
  _panOff(x, y, vx, vy) { const d = this.drag; this._pan = false; if (!d || !d.cut || !this.k) return; d.mv = Math.max(d.mv, Math.hypot(x - d.p.x, y - d.p.y)); const t = d.p.t + 100; d.h = [{ x: x - vx / 10, y: y - vy / 10, t: t - 100 }, { x, y, t }]; this.dragUp({ type: 'touchend', changedTouches: [{ clientX: x, clientY: y }], timeStamp: t }, 1); }
};
module.exports = Behavior({ methods });
