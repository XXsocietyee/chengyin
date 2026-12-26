/* 按返回：你那颗连影子一起从它现在的位置缩回正文里那颗；它那颗不缩，原地淡掉（fade）。只改它自己那几层怎么画，画布上别的东西不动。
   mine(scene, make) 记下 make() 里往场景加了哪几层；shrink(scene, 那几层) → 每帧 set({x, y, s})：原来 (a.x, a.y) 那一点挪到 (x, y)，大小乘 s。 */
'use strict';
function mine(scene, make) { const list = [], add = scene.add; scene.add = l => { list.push(l); return add(l); }; try { return [make(), list]; } finally { scene.add = add; } }
function shrink(scene, list, a, live) {
  const V = scene.view, q = { x: a.x, y: a.y, s: 1 };
  const matrix = V.matrix, moved = (o, h) => { const m = matrix(o, h), s = q.s, x = 2 * (q.x - s * a.x) / V.W - 1 + s, y = 1 - s - 2 * (q.y - s * a.y) / V.H; for (let c = 0; c < 16; c += 4) { m[c] = s * m[c] + x * m[c + 3]; m[c + 1] = s * m[c + 1] + y * m[c + 3]; } return m; };
  list.forEach(l => {
    const { draw, draw2d } = l; if (!live) l.step = null;   // 返回时停住，分点预览仍要转面和变色
    if (draw) l.draw = (...p) => { V.matrix = moved; try { draw(...p); } finally { V.matrix = matrix; } };
    if (draw2d) l.draw2d = (g, v) => { g.save(); g.translate(q.x, q.y); g.scale(q.s, q.s); g.translate(-a.x, -a.y); draw2d(g, v); g.restore(); };
  });
  return { set(x, y, s) { q.x = x; q.y = y; q.s = Math.max(0.001, s); }, at: p => ({ x: q.x + (p.x - a.x) * q.s, y: q.y + (p.y - a.y) * q.s, r: p.r * q.s }) };
}
/* 它那颗：还在原地、还是原来那么大，只是越来越淡。立体的改 body 的 op，放图的画完再按几成擦掉 */
function fade(scene, list, K) {
  const B = K.body; let o = 1; if (scene.gl) return { set(v) { if (B && B.U) B.U.op = Math.max(0, v); } };
  list.forEach(l => { const { draw2d } = l; if (draw2d) l.draw2d = (g, v) => { draw2d(g, v); if (o >= 1) return; const a = K.at(), r = a.r * 1.7; g.save(); g.globalCompositeOperation = 'destination-out'; g.globalAlpha = 1 - o; g.fillRect(a.x - r, a.y - r, r * 2, r * 2); g.restore(); }; });
  return { set(v) { o = Math.max(0, v); } };
}
module.exports = { mine, shrink, fade };
