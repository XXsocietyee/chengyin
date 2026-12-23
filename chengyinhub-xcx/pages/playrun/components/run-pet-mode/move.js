/* 路上的东西怎么动。纯逻辑：角度、快慢、幅度照原型 props.js 的 run / hit / tick / open / lift，层从 parts.js 来。
   const m = create();  step(m, mv, 秒)  每帧一次；draw(代号, m, mv, {t 秒, date, still}) → {rot, k, layers}，层的 pic 是图的代号
   mv：现在在对它做什么，都可以不给 {a 转了多少弧度, v 转得多快, down 按着, hits 敲中几次, hand 指针指哪, open 门开多少 0～1, lift 桶升多少 0～1, talk 在说话}
   rot 是整个绕脚底歪多少，k 是整个缩放。图是斜 .35 弧度拍的，绕竖轴、横轴转的用压扁来表现。 */
const { PARTS } = require('./parts.js');
const { sin, cos, min, max, abs, hypot, atan2, exp, PI } = Math, YAW = .35, SY = sin(YAW), CY = cos(YAW);
const create = () => ({ down: 0, hits: 0, sw: 0, d: 0, kn: 0, eye: 0, beam: 0, open: 0 });
function step(m, mv, dt) {
  const v = abs(mv.v || 0), go = (k, to, r) => { m[k] += (to - m[k]) * (1 - exp(-dt * r)); };
  if (mv.down && !m.down || (mv.hits || 0) > m.hits) m.sw = m.d = m.kn = 1; m.down = mv.down ? 1 : 0; m.hits = mv.hits || 0;
  m.sw *= exp(-dt * 1.4); m.d *= exp(-dt * 6); m.kn *= exp(-dt * 12); if (m.sw < .004) m.sw = 0; if (m.d < .004) m.d = 0; if (m.kn < .01) m.kn = 0;
  if (m.down || mv.talk) { m.eye = 1; m.beam = .34; } else { go('eye', max(min(1, v / 7), mv.open ? 1 : 0), 6); go('beam', max(min(1, v / 8) * .34, mv.open ? .3 : 0), 5); if (m.eye < .01) m.eye = 0; if (m.beam < .005) m.beam = 0; } go('open', mv.open || 0, 9); if (m.open < .002) m.open = 0;
}
/* 绕横轴转的摇把：杆变短、把手画一个扁圈。r 是把手离轴多远 */
const crank = (a, r, u) => ({ arm: { rot: atan2(-SY * sin(a), cos(a)), sy: hypot(SY * sin(a), cos(a)) }, grip: { dx: SY * r * sin(a) / u[0], dy: r * (cos(a) - 1) / u[1] } });
const HOW = {
  gramo(q) { const s = 1 + sin(q.t / .07) * .012 * min(2, q.v / 4), f = -q.a * .7; return { ...crank(q.a, 1.42, q.u), horn: { sx: s, sy: s }, shine: { dx: 1.6 * sin(f) / q.u[0], dy: .16 * (cos(f) - 1) / q.u[1] } }; },
  telegraph: q => ({ lever: { rot: q.m.down * .125 }, lamp: { alpha: q.m.down } }),
  clock(q) { const D = q.date, n = D.getMinutes() + D.getSeconds() / 60; return { hour: { rot: (D.getHours() % 12 + n / 60) * PI / 6 }, min: { rot: q.mv.hand == null ? n * PI / 30 : q.mv.hand }, bell: { rot: sin(q.t * 9) * .55 * q.m.sw } }; },
  sign(q) { const c = cos(q.a - YAW); return { a: c >= 0 && { sx: max(.04, c) }, b: c < 0 && { sx: max(.04, -c) } }; },
  gate(q) { const o = q.m.open * 1.3; return { left: { sx: cos(YAW + o) / CY }, right: { sx: cos(YAW - o) / CY } }; },
  tree: q => ({ crown: { rot: -sin(q.t * .9) * .012 } }),
  safe: q => ({ dial: { rot: q.a }, wheel: { rot: -q.a * .3 } }),
  well(q) { const l = min(1, q.mv.lift || 0); return { ...crank(q.a, 1.6, q.u), bucket: { dy: -l * 4.4 / q.u[1] }, rope: { sy: max(.02, 1 - l * 4.4 / 5.1) } }; },
  meter(q) { const c = cos(q.a - YAW); return { knob: { rot: q.a }, mark: c > .05 && { dx: 1.75 * (sin(q.a - YAW) + SY) / q.u[0], sx: c / CY } }; },
  radio(q) { const s = q.m.down ? 1.1 : 1 + sin(q.t / .06) * .03 * min(1, q.v / 4), x = -1.7 * sin(q.a * .5) * CY; return { knob: { rot: q.a }, needle: { dx: x / q.u[0], dy: x * .07 / q.u[1] }, horn: { sx: s, sy: s } }; },
  boat: q => ({ smoke: [0, 1, 2].map(i => { const u = (q.t * .3 + i / 3) % 1, s = (.4 + u) * (.7 + i * .3); return { dx: -u * 2.6 / q.u[0], dy: -u * 3.6 / q.u[1], sx: s, sy: s, alpha: .55 * (1 - u) }; }) }),
  seal: q => ({ stamp: { dy: -sin(q.m.d * PI) * 3.4 / q.u[1] } }),
  robot(q) {
    const u = q.still ? 0 : min(1, q.v / 7), h = sin(q.t / .42) * u * .4, n = Math.round(h / .2) + 2, y = (n - 2) * .2 - YAW, arm = i => ({ sy: cos(sin(q.t / .16 + i * PI) * u * .7) }), x0 = -CY - 1.85 * SY;
    const o = { key: { sy: max(.18, abs(cos(q.a))) }, left: arm(0), right: arm(1), eye: q.m.eye > .02 && [-1, 1].map(s => ({ dx: (s * cos(y) + 1.85 * sin(y) - x0) / q.u[0], sx: cos(y), alpha: q.m.eye * .8 })) }; for (let i = 0; i < 5; i++) o['head' + i] = i === n && {}; return o;
  },
  projector: q => ({ reel: { rot: q.a }, reel2: { rot: q.a }, beam: { alpha: q.m.beam } })
};
const LEAN = { boat: t => sin(t * 1.1) * .02, doll: t => -sin(t * 1.3) * .025 }, FILE = { reel2: 'reel' };
function draw(id, m, mv, o) {
  const P = PARTS[id]; if (!P) return { rot: 0, k: 1, layers: [] };
  const t = o.still ? 0 : o.t, q = { m: o.still ? { ...m, sw: 0, d: 0, kn: 0 } : m, mv, u: P.u, t, a: o.still ? 0 : mv.a || 0, v: o.still ? 0 : abs(mv.v || 0), date: o.date, still: o.still }, how = HOW[id] ? HOW[id](q) : {}, layers = [];
  P.l.forEach(([n, x, y, w, px, py]) => { const h = how[n]; if (h === false) return; [].concat(h || {}).forEach(e => { if (e.alpha == null || e.alpha > .01) layers.push({ pic: 'o:' + id + '-' + (FILE[n] || n), x, y, w, px, py, ...e }); }); });
  return { rot: LEAN[id] && !o.still ? LEAN[id](t) : 0, k: id === 'gate' ? 1 - q.m.kn * .02 : 1, layers };
}
module.exports = { create, step, draw };
