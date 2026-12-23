/* 扔出去的球。纯逻辑，单位和数值照原型 play3d.js 的 throw()：往前 d、左右 x、离地 y。 */
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), R = .62;
const start = (vx, vy, light) => { const s = clamp(vy, .3, 2.6), x = clamp(vx, -1.4, 1.4); return { d: 7, x: 0, y: 3.4, vd: 13 + s * 11, vx: x * 6, vy: 8 + s * 3.4, g: light ? 9 : 26, rot: 0, hit: 0, t: 0 }; };
function step(b, ms) {
  /* 按网页一帧的长短切成一样长的几步：贴着地的时候每一步都慢三成，步数多了就滚不远 */
  const o = Object.assign({}, b), n = Math.max(1, Math.round(ms * .06)), dt = ms / n / 1000; o.hit = 0;
  for (let i = 0; i < n; i++) { o.t += dt; o.vy -= o.g * dt; o.d += o.vd * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.rot += dt * 7; if (o.y < R) { o.y = R; if (o.vy < -3) o.hit++; o.vy = Math.abs(o.vy) > 3 ? -o.vy * .5 : 0; o.vx *= .7; o.vd *= .7; } }
  return o;
}
/* 最后停在哪 */
function rest(b) { let o = b; for (let i = 0; i < 400 && (o.vd > .4 || o.y > R + .01); i++) o = step(o, 16); return { d: Math.min(o.d, 60), x: o.x }; }
module.exports = { R, start, step, rest };
