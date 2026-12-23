const assert = require('node:assert/strict');
const {createScene} = require('../engine/scene'), {makeDie, restDie} = require('../engine/die'), {VX, FC} = require('../engine/geom'), F = require('./fake');

const scene = (o = {}) => createScene({canvas: o.gl ? F.canvas() : null, W: 390, H: 844, dpr: 2, look: 'stardust', pal: 'default', clock: F.clock(), ...o});
const rival = S => { const V = S.view, f = V.dist(V.Y(.4)) - 5; return restDie(S, {n: 16, d: f, x: V.W * f / V.f * .25, scale: 1.34}); };
const flush = async () => { for (let i = 0; i < 6; i++) await null; };
async function until(S, p, max = 12000) { let r, ok = false, t = 0; p.then(v => { r = v; ok = true; }); await flush(); while (!ok && t < max) { S.tick(1000 / 60); t += 1000 / 60; await flush(); } assert.ok(ok, '没等到'); return {r, t}; }

/* 独立反算：不碰 facing()。把十二个角按骰子现在的朝向转好、投到屏幕上，哪一面在屏幕上最正（法线和视线最近）就是朝人的那一面。
   视线照「站着的人往下看一点」算：从骰子指向镜头的水平方向，抬高 .36 弧度。 */
function shown(B, V) {
  const [x, y, z, w] = B.q, rot = [[1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y)], [2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x)], [2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)]];
  const P = VX.map(v => rot.map(r => r[0] * v[0] + r[1] * v[1] + r[2] * v[2])), ex = V.dx - B.p[0], ez = -V.dz - B.p[2], l = Math.hypot(ex, ez), eye = [ex / l * Math.cos(.36), Math.sin(.36), ez / l * Math.cos(.36)];
  let best = -9, num = 0; for (const f of FC) { const [a, b, c] = f.v.map(i => P[i]), n = [a[0] + b[0] + c[0], a[1] + b[1] + c[1], a[2] + b[2] + c[2]], m = Math.hypot(...n), d = (n[0] * eye[0] + n[1] * eye[1] + n[2] * eye[2]) / m; if (d > best) { best = d; num = f.num; } }
  return {num, best, flat: Math.min(...P.map(p => p[1])) * B.R + B.p[1]};
}

/* 三档到货时间轮着来：马上、滚到一半、等了很久 */
const WAIT = [0, 10, 350, 900, 2600];
module.exports = {assert, scene, rival, flush, until, shown, WAIT, makeDie, F};
