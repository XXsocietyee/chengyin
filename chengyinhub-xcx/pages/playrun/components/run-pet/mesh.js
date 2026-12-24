/* 会被手指按下去的一张面。照原型 play3d.js 的 flesh()：越靠近手指的地方被带得越多，整个身子还能左右歪、上下压。
   原型把图贴在 14×14 的网格上交给显卡；这里在二维画布上一块一块贴，弯得厉害的地方切得细，几乎没动的地方整块贴，缝都藏在重叠里。
   单位都是身高：x 往右，y 往上，脚底是 0。 */
const { NARROW } = require('./clips.js');
const R2 = .1, OFF = 1 /* 贴歪不超过这么多 css px */, LAP = 1.1 /* 每块多贴一圈 */, DEEP = 5;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/* 图上的一点到哪去了。soft = {x, y, dx, dy} 手指在哪、带了多远；lean 头顶偏多少；k = [横, 竖] 倍数 */
function warp(soft, lean, k) {
  const s = soft || { x: 0, y: 0, dx: 0, dy: 0 }, a = lean || 0, kx = k ? k[0] : 1, ky = k ? k[1] : 1;
  return (x, y) => { const w = s.dx || s.dy ? Math.exp(-((x - s.x) * (x - s.x) + (y - s.y) * (y - s.y)) / R2) : 0, h = clamp(y + .02, 0, 1.1); return [(x + s.dx * w) * kx + a * h * h, (y + s.dy * w * Math.min(1, h * 2)) * ky]; };
}
/* 一格的四边在哪，按身高算 */
const edge = b => ({ SIDE: b.w / 660, TOP: b.foot / 330, FOOT: (b.h - b.foot) / 330 });
/* 切成几块：横着弯切竖刀，竖着弯切横刀，哪边差得多先切哪边，都贴得平就不再切 */
function split(f, tall, box) {
  const { SIDE, TOP, FOOT } = edge(box || NARROW);
  const out = [], tol = OFF / tall, off = (p, u, v) => Math.abs(p[0] - (u[0] + v[0]) / 2) + Math.abs(p[1] - (u[1] + v[1]) / 2);
  /* a b 是下面两个角，c d 是上面两个角；nx ny 两边各切过几刀 */
  const go = (x0, y0, x1, y1, a, b, c, d, nx, ny) => {
    const xm = (x0 + x1) / 2, ym = (y0 + y1) / 2, e = f(xm, y0), g = f(xm, y1), l = f(x0, ym), r = f(x1, ym), m = f(xm, ym);
    const tw = (Math.abs(a[0] + d[0] - b[0] - c[0]) + Math.abs(a[1] + d[1] - b[1] - c[1])) / 4, ex = nx < 2 ? 9 : nx < DEEP ? Math.max(off(e, a, b), off(g, c, d), off(m, l, r)) : 0, ey = ny < 2 ? 9 : ny < DEEP ? Math.max(off(l, a, c), off(r, b, d), off(m, e, g)) : 0;
    if (Math.max(ex, ey) > tol || tw > tol && nx + ny < 2 * DEEP) {
      if (nx < DEEP && (ex > ey || ex === ey && nx <= ny || ny >= DEEP)) { go(x0, y0, xm, y1, a, e, c, g, nx + 1, ny); go(xm, y0, x1, y1, e, b, g, d, nx + 1, ny); } else { go(x0, y0, x1, ym, a, b, l, r, nx, ny + 1); go(x0, ym, x1, y1, l, r, c, d, nx, ny + 1); } return;
    }
    out.push({ x0, y0, x1, y1, X: (a[0] + b[0] + c[0] + d[0]) / 4, Y: (a[1] + b[1] + c[1] + d[1]) / 4, a: (b[0] - a[0] + d[0] - c[0]) / 2 / (x1 - x0), b: (b[1] - a[1] + d[1] - c[1]) / 2 / (x1 - x0), c: (c[0] - a[0] + d[0] - b[0]) / 2 / (y1 - y0), d: (c[1] - a[1] + d[1] - b[1]) / 2 / (y1 - y0) });
  };
  go(-SIDE, -FOOT, SIDE, TOP, f(-SIDE, -FOOT), f(SIDE, -FOOT), f(-SIDE, TOP), f(SIDE, TOP), 0, 0); return out;
}
/* 把一格图贴上去。ctx 的原点在脚底；cell = {x, y, w, h} 是这一格在大图里的位置 */
function lay(ctx, im, cell, parts, tall, flip, box) {
  const { SIDE, TOP, FOOT } = edge(box || NARROW), e = LAP / tall, W = 2 * SIDE, H = TOP + FOOT; let p = null;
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
