/* WebGL 那颗（die.js）和放图那颗（run-die-film）拎着、示范、弹回来时一样的那几步。B 是骰子的身子：p 在哪、kick 晃一下。 */
const {clamp} = require('./geom');
/* 每个场景里放着的别的骰子：别停到人家身上。两套骰子各记各的 */
const crowd = () => { const stay = new WeakMap(); return S => { if (!stay.has(S)) stay.set(S, new Set()); return stay.get(S); }; };
/* 人家那颗在画面上哪儿，按镜头平时站的地方算：停稳时镜头就在那儿 */
const avoid = (V, set) => [...set].map(({body: b}) => { const k = V.f / -b.p[2]; return {x: b.p[0] * k, y: (9.6 - b.p[1]) * k, r: b.R * k}; });
/* 像用一根有劲的皮筋吊着：p 是手指在屏幕上的位置，D 离镜头多远，FL 贴地时多高；vel 就地改 */
function reel(B, V, D, FL, vel, p, dt) {
  const m = (V.W / 2 - 45) * D / V.f, to = [V.dx + clamp((p.x - V.W / 2) * D / V.f, -m, m), clamp(9.6 - (p.y - V.hz) * D / V.f, FL, 9), -V.dz - D], N = Math.max(1, Math.ceil(dt / .008)), e = dt / N;
  for (let i = 0; i < N; i++) for (let j = 0; j < 3; j++) { vel[j] += ((to[j] - B.p[j]) * 190 - vel[j] * 19) * e; B.p[j] += vel[j] * e; }
  if (B.p[1] < FL) { B.p[1] = FL; vel[1] = Math.max(0, vel[1]); }
}
/* 拎得越久、甩得越快越热 */
const warm = (hot, held, vel, dt) => hot + (clamp(.62 * (1 - Math.exp(-held / 1.1)) + clamp(Math.hypot(...vel) / 34, 0, 1) * .55, 0, 1) - hot) * (1 - Math.exp(-dt * 7));
/* 示范：自己抬一下、往前送一下。at 是开始前的位置（没开始是 null），p 走到哪了。回 [做没做, 新的 at] */
function nudge(B, at, p) {
  if (!(p > 0)) { if (at) { B.p = at; B.kick(.3); } return [true, null]; } if (!at) { if (p > .15) return [false, null]; at = B.p.slice(); B.kick(.7); }
  B.p = [at[0], at[1] + 1.5 * Math.sin(Math.PI * p), at[2] - 2.4 * Math.sin(Math.PI * Math.pow(p, 1.5))]; return [true, at];
}
/* 弹回手里，走了 u 成 */
const arc = (B, a, to, u) => { B.p = [0, 1, 2].map(j => a[j] + (to[j] - a[j]) * u); B.p[1] += Math.sin(Math.PI * u) * 2.2; };
module.exports = {crowd, avoid, reel, warm, nudge, arc};
