'use strict';
// 开场路线图没有烘好的底图时，用代码画的那一套底：就是结局后路线图（components/run-map）的那四种，这里只把开场的路线换成它认的数，画成一张图。
//   bake({ L 布局, look, view:[屏宽, 屏高], make(w, h) 离屏画布, rest() 让一帧 }) → Promise<{ canvas, bleed, near, at }>
//   中间那块和 L 一样大；镜头横过来、放倒的时候会看到它外面，四边再各接一截翻过来的，bleed 是这张图摆在平面上哪儿（样式）
//   near 是路两边那一条，密一倍，盖在上面（at 是它摆哪儿）：飞的时候贴着地看的就是这一条
const LANDS = { stardust: () => require('../components/run-map/land-stardust.js'), paper: () => require('../components/run-map/land-paper.js'), survival: () => require('../components/run-map/land-survival.js'), cyber: () => require('../components/run-map/land-cyber.js') };
const { CONF } = require('../components/run-map/film.js');
const { hash } = require('../components/run-map/board.js');
const RF = require('../components/route-fly/timeline.js');
const UNIT = 390, SIDE = 1365, TWICE = 2, ASIDE = 460;   // 那几张底按 390 宽算粗细；二维画布一边最多多少

/** 屏幕四角最远看到平面外面多少：[左, 上, 右, 下]。飞的那一遍有长短两种走法（route-fly 先收到布局还是先挂上，会差这一下），两种都算 */
function ring(L, [W, H]) {
  const out = [0, 0, 0, 0], D = 1.5 * H;
  for (const tl of [true, false].map((quick) => RF.timeline(L, { W, H, quick }))) for (let t = 0; t <= tl.T_END; t += 32) {
    const c = tl.frameAt(t).cam, a = c.tilt * Math.PI / 180, cs = Math.cos(c.rot), sn = Math.sin(c.rot);
    for (const X of [-W / 2, W / 2]) for (const Y of [-0.6 * H, 0.4 * H]) {
      const v = Y * D / (D * Math.cos(a) + Y * Math.sin(a)), u = X * (D - v * Math.sin(a)) / D, x = c.x + (u * cs + v * sn) / c.s, y = c.y + (v * cs - u * sn) / c.s;
      [-x, -y, x - L.W, y - L.H].forEach((o, i) => { if (o > out[i]) out[i] = o; });
    }
  }
  return out.map((o, i) => (o ? Math.min(Math.ceil(o) + 24, i % 2 ? L.H : L.W) : 0));
}
/** 四边各接一截翻过来的：接缝两边是同一行像素，看不出接过 */
function spread(src, L, side, make) {
  const k = src.width / L.W, q = src.height / L.H, [l, t, r, b] = side.map((o, i) => Math.round(o * (i % 2 ? q : k))), w = src.width, h = src.height, out = make(w + l + r, h + t + b), x = out.getContext('2d');
  for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) {
    if ((i < 0 && !l) || (i > 0 && !r) || (j < 0 && !t) || (j > 0 && !b)) continue;
    x.setTransform(i ? -1 : 1, 0, 0, j ? -1 : 1, l + (i < 0 ? 0 : i ? 2 * w : 0), t + (j < 0 ? 0 : j ? 2 * h : 0)); x.drawImage(src, 0, 0);
  }
  return { canvas: out, bleed: `left:${-l / k}px;top:${-t / q}px;width:${out.width / k}px;height:${out.height / q}px;` };
}

/** 末世的地是一格一格算的，放大就糊：贴着地看的那条上再撒一层细砂，只加粗细，不改颜色 */
function grit(c, make) {
  const n = 256, t = make(n, n), y = t.getContext('2d'), m = y.createImageData(n, n), x = c.getContext('2d'); let s = 7;
  for (let i = 0; i < m.data.length; i += 4) { s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff; const v = s >> 16 & 255; m.data[i] = m.data[i + 1] = m.data[i + 2] = v > 127 ? 255 : 0; m.data[i + 3] = Math.abs(v - 127) * 0.22; }
  y.putImageData(m, 0, 0); x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = x.createPattern(t, 'repeat'); x.fillRect(0, 0, c.width, c.height); t.width = t.height = 1;
}
async function bake({ L, look, seed, view, make, rest }) {
  const lk = LANDS[look] ? look : 'stardust', Q = CONF[lk], u = UNIT / Math.min(L.W, L.H), W = L.W * u, H = L.H * u, dpr = Math.min(1024 / UNIT, SIDE / Math.max(W, H));
  const fine = dpr * TWICE, pts = L.path.map((p) => ({ x: p.x * u, y: p.y * u })), tmp = [], canvas = (w, h) => { const c = make(Math.max(1, Math.round(w)), Math.max(1, Math.round(h))); tmp.push(c); return c; };
  const v = { W, H, dpr: fine, seed: hash(seed || lk), pts, stops: L.stopPts.map((p) => ({ x: p.x * u, y: p.y * u })), tint: Q.tint, sky: Q.sky, make: canvas, tile: [0, Math.round(H * fine)], at: (x) => x.setTransform(fine, 0, 0, fine, 0, 0), keep: (f) => f() };
  await rest(); const paint = LANDS[lk]()(v);
  await rest(); const out = paint(true);
  await rest(); const base = canvas(W * dpr, H * dpr), g = base.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(out, 0, 0, base.width, base.height);
  const big = spread(base, L, ring(L, view), make), xs = L.path.map((p) => p.x), ys = L.path.map((p) => p.y), k = u * fine;
  await rest(); const l = Math.max(0, Math.min(...xs) - ASIDE), t = Math.max(0, Math.min(...ys) - ASIDE), w = Math.min(L.W, Math.max(...xs) + ASIDE) - l, h = Math.min(L.H, Math.max(...ys) + ASIDE) - t;
  const near = make(Math.round(w * k), Math.round(h * k)), n = near.getContext('2d'); n.drawImage(out, -l * k, -t * k); if (lk === 'survival') grit(near, canvas);
  tmp.forEach((c) => { c.width = 1; c.height = 1; });
  return { ...big, near, at: `left:${l}px;top:${t}px;width:${w}px;height:${h}px;` };
}
module.exports = { bake, ring, spread };
