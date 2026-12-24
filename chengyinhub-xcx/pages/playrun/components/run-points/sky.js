// 分点的把手跟手（Skyline）：手势和把手都在 UI 线程；过了线的数字由逻辑层改共享变量，不 setData。写法照 ../run-card/sky.js；式子同 engine/deal.js 和 drag.wxs（测试逐点对拍）。
// 刚按下、手势还没判定的那一小段，以及第二根手指在的时候，用逻辑层报来的手指位置。
const GAP = 32, OLD = 12;      // OLD：逻辑层又收了这么多下、手势却没动静，就不信手势那个位置了
const W = typeof wx !== 'undefined' && wx.worklet ? wx.worklet : null, runOnJS = W ? W.runOnJS : null;
const ok = c => !!(W && c.renderer === 'skyline' && typeof c.applyAnimatedStyle === 'function');

/** r：[左边, 宽, 一格, N, 生命上限, 体力上限, 幸运上限]。第 j 个分界到第 p 格，两个分界各在哪 */
function cut(r, j, a, b, p) {
  'worklet';
  const N = r[3]; let c = a, d = b;
  if (j === 0) {
    c = Math.max(Math.max(1, N - r[6] - r[5]), Math.min(Math.min(r[4], N - 1), p)); d = Math.max(Math.max(c + 1, N - r[6]), Math.min(Math.min(N, c + r[5]), b));
  } else {
    d = Math.max(Math.max(2, N - r[6]), Math.min(Math.min(N, r[4] + r[5]), p)); c = Math.max(Math.max(1, d - r[5]), Math.min(Math.min(r[4], d - 1), a));
  }
  return [c, d];
}
/** 手指在 x：回 [两个分界, 两个把手的位置]。到头了只让出 4 像素 */
function spot(r, j, off, a, b, x) {
  'worklet';
  const u = r[2], at = Math.max(0, Math.min(r[1], x - r[0] - off)), q = cut(r, j, a, b, Math.round((at - GAP * (j + 0.5)) / u)), k = [q[0] * u + GAP / 2, q[1] * u + GAP * 1.5];
  const e = cut(r, j, q[0], q[1], q[j] + (at > k[j] ? 1 : -1)), m = at === k[j] || e[0] !== q[0] || e[1] !== q[1] ? u * 0.62 : 4;
  k[j] = Math.max(k[j] - m, Math.min(k[j] + m, at));
  return [q[0], q[1], k[0], k[1]];
}
/** st 只有逻辑层写：{g: grip 那一串数, x 手指, m 第几下, solo 一根手指, cut}；ux 只有手势写：{x, m}；at 没拿着时停在哪 */
function knob(st, ux, at, i) {
  return () => {
    'worklet';
    const s = st.value, q = ux.value, g = s.g;
    const x = g[0] !== i ? at.value : spot(g.slice(6), g[0], g[1], g[2], g[3], s.solo && s.m - q.m < OLD ? q.x : s.x)[2 + i];
    return { transform: 'translateX(' + x.toFixed(2) + 'px)' };
  };
}
const col = (l, w, o) => () => { 'worklet'; return { width: w.value.toFixed(2) + 'px', transform: 'translateX(' + l.value.toFixed(2) + 'px)', opacity: o.value }; };
const reel = n => () => { 'worklet'; return { transform: 'translateY(' + n.value.toFixed(2) + 'px)' }; };
const dim = o => () => { 'worklet'; return { opacity: o.value }; };

const methods = {
  /* 一样东西慢慢走到 to；第一次、减弱动态、ms 是 0 就直接到 */
  _skyGo(k, to, ms) {
    const s = this._sv, t = this._to; if (t[k] === to) return;
    if (!s[k]) s[k] = W.shared(to); else s[k].value = ms && !this.data.reduced ? W.timing(to, { duration: ms, easing: W.Easing.bezier(0.3, 0.7, 0.2, 1) }) : to;
    t[k] = to;
  },
  /** 逻辑层这边变了：告诉 UI 线程。能拖了、节点也在了，才把样式接上 */
  _skyPut(x, n) {
    const f = this._flow; if (!f) return;
    this._m = (this._m || 0) + (n || 0); if (x !== undefined) this._fx = x;
    const g = this._grip(), s = { g, x: this._fx || 0, m: this._m, solo: this._solo !== false, cut: !!this._cut };
    if (!this._st) { this._st = W.shared(s); this._ux = W.shared({ x: 0, m: -OLD }); this._sv = {}; this._to = {}; }
    const now = g.slice(0, 4).join() + '|' + g.slice(6).join();
    if (g.length > 6 && now !== this._now) {
      this._now = now;
      for (let i = 0; i < 2; i++) { if (g[0] === i) { this._to['x' + i] = null; continue; } if (this._to['x' + i] === null) this._sv['x' + i].value = f.at; this._skyGo('x' + i, g[4 + i], 160); }
      f.cols.forEach((c, i) => { this._skyGo('l' + i, c.l, 160); this._skyGo('w' + i, c.w, 0); this._skyGo('n' + i, -52 * c.n, 220); this._skyGo('o' + i, c.n ? 1 : 0.45, 200); });
      f.knobs.forEach((k, i) => { this._skyGo('a' + i * 2, k.l ? 1 : 0.22, 150); this._skyGo('a' + (i * 2 + 1), k.r ? 1 : 0.22, 150); });
    }
    this._st.value = s;
    if (this._tied === this.data.knobOn) return;
    this._tied = this.data.knobOn; if (!this._tied) return;
    const v = this._sv, tie = (k, f) => getApp().globalData.bindTo(this, 'run-points', k, f);
    for (let i = 0; i < 2; i++) tie('.rp__h' + i, knob(this._st, this._ux, v['x' + i], i));
    for (let i = 0; i < 3; i++) { tie('.rp__col' + i, col(v['l' + i], v['w' + i], v['o' + i])); tie('.rp__reel' + i, reel(v['n' + i])); }
    for (let i = 0; i < 4; i++) tie('.rp__ar' + i, dim(v['a' + i]));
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
module.exports = { ok, spot, OLD, behavior: Behavior({ methods }) };
