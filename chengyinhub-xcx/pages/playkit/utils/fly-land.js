'use strict';
// 开场路线图没有烘好的底图时，用代码画的那一套底：就是结局后路线图（components/run-map）的那四种抽象路线，这里只把开场的路线换成它认的数，画成一张图。
//   bake({ L 布局, look, view:[屏宽, 屏高, 像素比], make(w, h) 离屏画布, rest() 让一帧 }) → Promise<{ canvas, bleed, near, at, clear }>；clear 是没有底色的（星尘、城市，底下垫远景），要存成带透明的
//   中间那块和 L 一样大；镜头横过来、放倒的时候会看到它外面，四边再各接一截翻过来的，bleed 是这张图摆在平面上哪儿（样式）
//   near 是路两边那一条，按可用像素画细，盖在上面（at 是它摆哪儿）：飞的时候贴着地看的就是这一条
const LANDS = { stardust: () => require('../components/run-map/land-stardust.js'), paper: () => require('../components/run-map/land-paper.js'), survival: () => require('../components/run-map/land-survival.js'), cyber: () => require('../components/run-map/land-cyber.js') };
const { CONF } = require('../components/run-map/film.js');
const { hash } = require('../components/run-map/board.js');
const { opening } = require('../components/route-fly/beside.js');
const { has } = require('./far.js');
const { MAX_SIDE } = require('../../../utils/canvas-scale.js');
const UNIT = 390, SIDE = MAX_SIDE, TWICE = 2, ASIDE = 460;   // 那几张底按 390 宽算粗细；二维画布一边最多多少

/** 屏幕四角最远看到平面外面多少：[左, 上, 右, 下]。飞的那一遍有长短两种走法（route-fly 先收到布局还是先挂上，会差这一下），两种都算 */
function ring(L, [W, H]) {
  const out = [0, 0, 0, 0], D = 1.5 * H;
  for (const tl of [true, false].map((quick) => opening(L, { W, H, quick }))) for (let t = 0; t <= tl.T_END; t += 32) {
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

/** 画到一半走了、画不成：建过的一块不留，全缩掉 */
async function bake(o) {
  const all = [], make = (w, h) => { const c = o.make(w, h); all.push(c); return c; };
  try { return await draw({ ...o, make }); } catch (e) { all.forEach((c) => { c.width = c.height = 1; }); throw e; }
}
async function draw({ L, look, seed, view, make, rest }) {
  const lk = LANDS[look] ? look : 'stardust', Q = CONF[lk], u = UNIT / Math.min(L.W, L.H), W = L.W * u, H = L.H * u, baseScale = Math.min(1024 / UNIT, SIDE / Math.max(W, H));
  // 带屏幕倍数的是实机飞越。先给翻边留足像素，不能画好才缩。两项旧参数的离线导出保留原采样。
  const side = ring(L, view), ratio = view[2];
  const mw = ratio ? Math.min(SIDE, view[0] * ratio) : Infinity, mh = ratio ? Math.min(SIDE, view[1] * ratio) : Infinity;
  const fine = Math.min(baseScale * TWICE, mw / W, mh / H);
  // 四边和底图分别取整，给每轴的三次舍入留 3 像素。
  const dpr = Math.min(baseScale, (mw - 3) / (W + (side[0] + side[2]) * u), (mh - 3) / (H + (side[1] + side[3]) * u));
  const pts = L.path.map((p) => ({ x: p.x * u, y: p.y * u })), tmp = [], canvas = (w, h) => { const c = make(Math.max(1, Math.round(w)), Math.max(1, Math.round(h))); tmp.push(c); return c; };
  const v = { W, H, dpr: fine, grainScale: fine / (baseScale * TWICE), seed: hash(seed || lk), pts, stops: L.stopPts.map((p) => ({ x: p.x * u, y: p.y * u })), tint: Q.tint, sky: Q.sky, clear: has(lk), make: canvas, tile: [0, Math.round(H * fine)], at: (x) => x.setTransform(fine, 0, 0, fine, 0, 0), keep: (f) => f() };
  await rest(); const paint = LANDS[lk]()(v);
  await rest(); const out = paint(false);   // 没亮的那一张：亮的是走过去的线和站，route-fly 自己画
  await rest(); const base = canvas(W * dpr, H * dpr), g = base.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(out, 0, 0, base.width, base.height);
  const xs = L.path.map((p) => p.x), ys = L.path.map((p) => p.y), k = u * fine;
  await rest(); const l = Math.max(0, Math.min(...xs) - ASIDE), t = Math.max(0, Math.min(...ys) - ASIDE), w = Math.min(L.W, Math.max(...xs) + ASIDE) - l, h = Math.min(L.H, Math.max(...ys) + ASIDE) - t;
  const near = make(Math.round(w * k), Math.round(h * k)), n = near.getContext('2d'); n.drawImage(out, -l * k, -t * k);
  // 裁完近景就不再读双倍源图。扩边只读缩好的底，避免两张大图同时占着。
  tmp.forEach((c) => { if (c !== base) c.width = c.height = 1; });
  const big = spread(base, L, side, make);
  base.width = base.height = 1;
  return { ...big, clear: v.clear, near, at: `left:${l}px;top:${t}px;width:${w}px;height:${h}px;` };
}
module.exports = { bake, ring, spread };
