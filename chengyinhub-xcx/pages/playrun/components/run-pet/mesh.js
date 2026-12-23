/* 会被手指按下去的一张面。照原型 play3d.js 的 flesh()：越靠近手指的地方被带得越多，整个身子还能左右歪、上下压。
   原型把图贴在 14×14 的网格上交给显卡；这里在二维画布上一块一块贴，弯得厉害的地方切得细，几乎没动的地方整块贴，缝都藏在重叠里。
   单位都是身高：x 往右，y 往上，脚底是 0。 */
const R2 = .1, SIDE = 480 / 330 / 2, TOP = 470 / 330, FOOT = 38 / 330, OFF = .7 /* 贴歪不超过这么多 css px */, LAP = .9 /* 每块多贴一圈 */, DEEP = 5;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/* 图上的一点到哪去了。soft = {x, y, dx, dy} 手指在哪、带了多远；lean 头顶偏多少；k = [横, 竖] 倍数 */
function warp(soft, lean, k) {
  const s = soft || { x: 0, y: 0, dx: 0, dy: 0 }, a = lean || 0, kx = k ? k[0] : 1, ky = k ? k[1] : 1;
  return (x, y) => { const w = s.dx || s.dy ? Math.exp(-((x - s.x) * (x - s.x) + (y - s.y) * (y - s.y)) / R2) : 0, h = clamp(y + .02, 0, 1.1); return [(x + s.dx * w) * kx + a * h * h, (y + s.dy * w * Math.min(1, h * 2)) * ky]; };
}
/* 切成几块：四个角加正中和贴平的差多少，差多了就一分为四 */
function split(f, tall) {
  const out = [], tol = OFF / tall, go = (x0, y0, x1, y1, a, b, c, d, n) => {
    const xm = (x0 + x1) / 2, ym = (y0 + y1) / 2, mx = (a[0] + b[0] + c[0] + d[0]) / 4, my = (a[1] + b[1] + c[1] + d[1]) / 4, m = f(xm, ym);
    const e = f(xm, y0), g = f(xm, y1), l = f(x0, ym), r = f(x1, ym), off = (p, u, v) => Math.abs(p[0] - (u[0] + v[0]) / 2) + Math.abs(p[1] - (u[1] + v[1]) / 2);
    if (n < DEEP && (n < 2 || Math.max((Math.abs(a[0] + d[0] - b[0] - c[0]) + Math.abs(a[1] + d[1] - b[1] - c[1])) / 4, Math.abs(m[0] - mx) + Math.abs(m[1] - my), off(e, a, b), off(g, c, d), off(l, a, c), off(r, b, d)) > tol)) { go(x0, y0, xm, ym, a, e, l, m, n + 1); go(xm, y0, x1, ym, e, b, m, r, n + 1); go(x0, ym, xm, y1, l, m, c, g, n + 1); go(xm, ym, x1, y1, m, r, g, d, n + 1); return; }
    out.push({ x0, y0, x1, y1, X: mx, Y: my, a: (b[0] - a[0] + d[0] - c[0]) / 2 / (x1 - x0), b: (b[1] - a[1] + d[1] - c[1]) / 2 / (x1 - x0), c: (c[0] - a[0] + d[0] - b[0]) / 2 / (y1 - y0), d: (c[1] - a[1] + d[1] - b[1]) / 2 / (y1 - y0) });
  };
  go(-SIDE, -FOOT, SIDE, TOP, f(-SIDE, -FOOT), f(SIDE, -FOOT), f(-SIDE, TOP), f(SIDE, TOP), 0); return out;
}
/* 把一格图贴上去。ctx 的原点在脚底；cell = {x, y, w, h} 是这一格在大图里的位置 */
function lay(ctx, im, cell, parts, tall, flip) {
  const e = LAP / tall, W = 2 * SIDE, H = TOP + FOOT; let p = null;
  ctx.save();
  parts.forEach(q => {
    /* 图上 (x, y) → 画布：直接换到这一块，不反复 save */
    const m = [q.a * tall, -q.b * tall, -q.c * tall, q.d * tall, (q.X - q.a * (q.x0 + q.x1) / 2 - q.c * (q.y0 + q.y1) / 2) * tall, -(q.Y - q.b * (q.x0 + q.x1) / 2 - q.d * (q.y0 + q.y1) / 2) * tall];
    if (Math.abs(m[0] * m[3] - m[1] * m[2]) < 1e-6) return;
    if (p) { const D = p[0] * p[3] - p[1] * p[2], i = [p[3] / D, -p[1] / D, -p[2] / D, p[0] / D], x = m[4] - p[4], y = m[5] - p[5]; ctx.transform(i[0] * m[0] + i[2] * m[1], i[1] * m[0] + i[3] * m[1], i[0] * m[2] + i[2] * m[3], i[1] * m[2] + i[3] * m[3], i[0] * x + i[2] * y, i[1] * x + i[3] * y); } else ctx.transform(m[0], m[1], m[2], m[3], m[4], m[5]);
    p = m;
    const x0 = Math.max(-SIDE, q.x0 - e), x1 = Math.min(SIDE, q.x1 + e), y0 = Math.max(-FOOT, q.y0 - e), y1 = Math.min(TOP, q.y1 + e), w = (x1 - x0) / W * cell.w, h = (y1 - y0) / H * cell.h, sy = cell.y + (TOP - y1) / H * cell.h;
    if (flip) { ctx.transform(-1, 0, 0, 1, 0, 0); p = [-m[0], -m[1], m[2], m[3], m[4], m[5]]; ctx.drawImage(im, cell.x + (SIDE - x1) / W * cell.w, sy, w, h, -x1, -y1, x1 - x0, y1 - y0); } else ctx.drawImage(im, cell.x + (x0 + SIDE) / W * cell.w, sy, w, h, x0, -y1, x1 - x0, y1 - y0);
  });
  ctx.restore();
}
module.exports = { warp, split, lay };
