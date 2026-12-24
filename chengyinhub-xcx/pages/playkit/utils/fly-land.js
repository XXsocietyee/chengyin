'use strict';
// 开场路线图没有烘好的底图时，用代码画的那一套底：就是结局后路线图（components/run-map）的那四种，这里只把开场的路线换成它认的数，画成一张图。
//   bake({ L 布局, look, make(w, h) 离屏画布, rest() 让一帧 }) → Promise<画布>；L 的宽高多大，图就铺多大
const LANDS = { stardust: () => require('../components/run-map/land-stardust.js'), paper: () => require('../components/run-map/land-paper.js'), survival: () => require('../components/run-map/land-survival.js'), cyber: () => require('../components/run-map/land-cyber.js') };
const { CONF } = require('../components/run-map/film.js');
const { hash } = require('../components/run-map/board.js');
const UNIT = 390, SIDE = 1365;   // 那几张底按 390 宽算粗细；二维画布一边最多多少

async function bake({ L, look, seed, make, rest }) {
  const lk = LANDS[look] ? look : 'stardust', Q = CONF[lk], u = UNIT / Math.min(L.W, L.H), W = L.W * u, H = L.H * u, dpr = Math.min(1024 / UNIT, SIDE / Math.max(W, H));
  const pts = L.path.map((p) => ({ x: p.x * u, y: p.y * u })), tmp = [], canvas = (w, h) => { const c = make(Math.max(1, Math.round(w)), Math.max(1, Math.round(h))); tmp.push(c); return c; };
  const v = { W, H, dpr, seed: hash(seed || lk), pts, stops: L.stopPts.map((p) => ({ x: p.x * u, y: p.y * u })), tint: Q.tint, sky: Q.sky, make: canvas, tile: [0, Math.round(H * dpr)], at: (x) => x.setTransform(dpr, 0, 0, dpr, 0, 0), keep: (f) => f() };
  await rest(); const paint = LANDS[lk]()(v);
  await rest(); const out = paint(true);
  tmp.forEach((c) => { if (c !== out) { c.width = 1; c.height = 1; } });
  return out;
}
module.exports = { bake };
