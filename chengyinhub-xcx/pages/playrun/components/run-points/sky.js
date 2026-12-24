// 分点的把手跟手（Skyline）：手势和把手都在 UI 线程，数字还是 engine 算。写法照 ../run-card/sky.js；式子同 engine/deal.js 和 drag.wxs（测试逐点对拍）。
// 刚按下、手势还没判定的那一小段，以及第二根手指在的时候，用逻辑层报来的手指位置；也不 setData。
const GAP = 42, OLD = 12;      // OLD：逻辑层又收了这么多下、手势却没动静，就不信手势那个位置了
const W = typeof wx !== 'undefined' && wx.worklet ? wx.worklet : null, runOnJS = W ? W.runOnJS : null;
const ok = c => !!(W && c.renderer === 'skyline' && typeof c.applyAnimatedStyle === 'function');

/** r：[左边, 宽, l, u, N, 生命上限, 体力上限, 幸运上限]。回 [两个分界, 两个把手的位置] */
function spot(r, j, off, a, b, x) {
  'worklet';
  const l = r[2], u = r[3], N = r[4], at = Math.max(l, Math.min(r[1] - l, x - r[0] - off)), p = Math.round((at - l - GAP * (j + 0.5)) / u);
  let c = a, d = b;
  if (j === 0) {
    c = Math.max(Math.max(1, N - r[7] - r[6]), Math.min(Math.min(r[5], N - 1), p)); d = Math.max(Math.max(c + 1, N - r[7]), Math.min(Math.min(N, c + r[6]), b));
  } else {
    d = Math.max(Math.max(2, N - r[7]), Math.min(Math.min(N, r[5] + r[6]), p)); c = Math.max(Math.max(1, d - r[6]), Math.min(Math.min(r[5], d - 1), a));
  }
  const k = [l + c * u + GAP / 2, l + d * u + GAP * 1.5];
  k[j] = Math.max(k[j] - u * 0.62, Math.min(k[j] + u * 0.62, at));
  return [c, d, k[0], k[1]];
}
/** st 只有逻辑层写：{g: grip 那一串数, x 手指, m 第几下, solo 一根手指, cut}；ux 只有手势写：{x, m} */
function knob(st, ux, i) {
  return () => {
    'worklet';
    const s = st.value, q = ux.value, g = s.g;
    const x = g[0] < 0 ? g[4 + i] : spot(g.slice(6), g[0], g[1], g[2], g[3], s.solo && s.m - q.m < OLD ? q.x : s.x)[2 + i];
    return { transform: 'translateX(' + x.toFixed(2) + 'px)' };
  };
}

const methods = {
  /** 逻辑层这边变了：告诉 UI 线程。节点刚出来的那一次把两个把手接上 */
  _skyPut(x, n) {
    if (!this._flow) return;
    this._m = (this._m || 0) + (n || 0); if (x !== undefined) this._fx = x;
    const s = { g: this._grip(), x: this._fx || 0, m: this._m, solo: this._solo !== false, cut: !!this._cut };
    if (!this._st) { this._st = W.shared(s); this._ux = W.shared({ x: 0, m: -OLD }); } else this._st.value = s;
    if (this._tied === this.data.on) return;
    this._tied = this.data.on;
    if (this._tied) for (let i = 0; i < 2; i++) this.applyAnimatedStyle('.rp__h' + i, knob(this._st, this._ux, i));
  },
  onPan(e) {
    'worklet';
    if (!this._st) return;
    const s = this._st.value;
    if (e.state === 1 || e.state === 2) {
      this._ux.value = { x: e.absoluteX, m: s.m };
      if (e.state === 1 || s.cut) runOnJS(this._panAt.bind(this))(e.absoluteX);
    } else if (e.state > 2) runOnJS(this._panEnd.bind(this))();
  },
  /* 手势判定生效时系统会不会给普通触摸发 touchcancel，文档没写：真发了就由手势接着报手指，拖动不断 */
  _skyCut() { this._cut = true; this._skyPut(); clearTimeout(this._cutAt); this._cutAt = setTimeout(() => { if (!this._pan) this._skyFree(); }, 60); },
  _skyFree() { clearTimeout(this._cutAt); if (!this._cut) return; this._cut = false; if (this._flow) this._flow.up(); },
  _panAt(x) { this._pan = true; if (this._cut && this._flow) this._slide(x); },
  _panEnd() { this._pan = false; this._skyFree(); },
};
module.exports = { ok, spot, knob, OLD, behavior: Behavior({ methods }) };
