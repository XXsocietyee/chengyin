/* 地图的底和线，四套主题各画各的。【F1b】现在是占位
   LAND.bake(T, view) → Promise<{base, lit}>：两张同样大的 canvas（view.W×view.H×view.dpr）。base 还没走过，lit 走过以后亮起来的样子；map.js 沿着路一点点把 lit 刷上去
   LAND.line(x, look, pts, n, t)：在 x 上把 pts 的前 n 个点画成走过的路，纯函数；LAND.dash(x, look, pts)：还没走的路 */
/* 每套主题一个文件：land-<主题>.js 里写 LAND.of.<主题> = {bake, line, dash}，三个函数的参数和下面一样；没有的用占位 */
const LAND = {of: {}, get(k) { return this.of[k] || this.none; }, bake(T, v) { return this.get(T.look).bake(T, v); }, line(x, look, ...a) { return this.get(look).line(x, look, ...a); }, dash(x, look, ...a) { return this.get(look).dash(x, look, ...a); },
  none: {async bake(T, v) { const m = c => { const e = h('canvas', {width: v.W * v.dpr, height: v.H * v.dpr}), x = e.getContext('2d'); x.fillStyle = c; x.fillRect(0, 0, e.width, e.height); return e; }; return {base: m('#8a7d63'), lit: m('#b3a37e')}; }, line(x, look, p, n) { x.strokeStyle = '#b0301f'; x.lineWidth = 4; x.beginPath(); p.slice(0, n).forEach((q, i) => i ? x.lineTo(q.x, q.y) : x.moveTo(q.x, q.y)); x.stroke(); }, dash() {}}};
