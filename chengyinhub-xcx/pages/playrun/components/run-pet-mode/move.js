/* 路上的东西怎么动。纯逻辑：角度、快慢、幅度照原型 props.js 的 run / hit / tick / open / lift，层从 parts.js 来。
   const m = create();  step(m, mv, 秒)  每帧一次；draw(代号, m, mv, {t 秒, date, still, view 哪一套图, 不给就是路上那套}) → {rot, k, layers}，层的 pic 是图的代号
   mv：现在在对它做什么，都可以不给 {a 转了多少弧度, v 转得多快, down 按着, hits 敲中几次, hand 指针指哪, open 门开多少 0～1, lift 桶升多少 0～1, talk 在说话}
   rot 是整个绕脚底歪多少，k 是整个缩放。图是照网页的镜头、在那个角度拍的（parts.js 的 AT），绕竖轴、横轴转的用压扁来表现，按拍的那个地方的透视算：斜 WY 弧度，立在 FAR 外、偏右 OFF，眼睛高 EYE（折成东西自己的单位）。 */
const PARTS = require('./parts.js'), { O, VIEW, ROAD } = require('./things.js');
const { sin, cos, min, max, abs, hypot, atan2, exp, PI } = Math
const AT = { ...PARTS.AT, 12: { ...PARTS.AT[15], ...PARTS.ASK_AT } };
const create = () => ({ tune: null, down: 0, hits: 0, sw: 0, d: 0, kn: 0, eye: 0, beam: 0, open: 0 });
function step(m, mv, dt) {
  const v = abs(mv.v || 0), go = (k, to, r) => { m[k] += (to - m[k]) * (1 - exp(-dt * r)); };
  if (mv.a != null) m.tune = mv.a;
  if (mv.down && !m.down || (mv.hits || 0) > m.hits) m.sw = m.d = m.kn = 1; m.down = mv.down ? 1 : 0; m.hits = mv.hits || 0;
  m.sw *= exp(-dt * 1.4); m.d *= exp(-dt * 6); m.kn *= exp(-dt * 12); if (m.sw < .004) m.sw = 0; if (m.d < .004) m.d = 0; if (m.kn < .01) m.kn = 0;
  if (m.down || mv.talk) { m.eye = 1; m.beam = .34; } else { go('eye', max(min(1, v / 7), mv.open ? 1 : 0), 6); go('beam', max(min(1, v / 8) * .34, mv.open ? .3 : 0), 5); if (m.eye < .01) m.eye = 0; if (m.beam < .005) m.beam = 0; } go('open', mv.open || 0, 9); if (m.open < .002) m.open = 0;
}
/* 绕横轴转的摇把：杆变短、把手画一个歪的扁圈。r 是把手离轴多远，x、y 是轴在哪 */
const lens = (id, v) => { const [d, x, s] = (AT[v] || AT[0])[id] || (AT[v] || AT[0])[''], z = O[id].k * s, WY = -v / 100; return { WY, SY: sin(-WY), CY: cos(WY), FAR: d / z, OFF: x / z, EYE: 9.6 / z }; };
const crank = (a, r, u, x, y, { WY, OFF, FAR, EYE }) => { const z = -r * sin(a), X = z * (sin(WY) + (OFF + x * cos(WY)) / FAR * cos(WY)), Y = r * cos(a) - z * (y - EYE) / FAR * cos(WY); return { arm: { rot: atan2(-X, Y), sy: hypot(X, Y) / r }, grip: { dx: X / u[0], dy: (Y - r) / u[1] } }; };
/* 绕竖轴转的牌子，转过 a 以后看起来多宽、多高：n 是牌子伸出多长 */
const swing = (a, n, { WY, OFF, FAR }) => { const g = a + WY, k = 1 + n * sin(g) / FAR; return [((OFF + n * cos(g)) / k - OFF) / n, 1 / (1 + n * sin(g) / FAR / 2)]; };
const HOW = {
  gramo(q) { const s = 1 + sin(q.t / .07) * .012 * min(2, q.v / 4), f = -q.a * .7, e = q.e; return { ...crank(q.a, 1.42, q.u, 4.05, 2.3, e), horn: { sx: s, sy: s }, shine: q.v > .05 && { dx: 1.6 * (sin(f + e.WY) - sin(e.WY)) / q.u[0], dy: 1.6 * (e.EYE - 4.5) / e.FAR * (cos(f + e.WY) - e.CY) / q.u[1] } }; },
  telegraph: q => ({ lever: { rot: q.m.down * .125 }, lamp: { alpha: q.m.down } }),
  clock(q) { const D = q.date, n = D.getMinutes() + D.getSeconds() / 60; return { hour: { rot: (D.getHours() % 12 + n / 60) * PI / 6 }, min: { rot: q.mv.hand == null ? n * PI / 30 : q.mv.hand }, bell: { rot: sin(q.t * 9) * .55 * q.m.sw } }; },
  sign(q) { const [c, h] = swing(q.a, 7.2, q.e); return { a: c >= 0 && { sx: max(.04, c), sy: h }, b: c < 0 && { sx: max(.04, -c), sy: h } }; },
  gate(q) { const o = q.m.open * 1.3, { WY, CY } = q.e; return { left: { sx: cos(o - WY) / CY }, right: { sx: cos(o + WY) / CY } }; },
  tree: q => ({ crown: { rot: -sin(q.t * .9) * .012 } }),
  safe: q => ({ dial: { rot: q.a }, wheel: { rot: -q.a * .3 } }),
  well(q) { const l = min(1, q.mv.lift || 0); return { ...crank(q.a, 1.6, q.u, 3.8, 8.4, q.e), bucket: { dy: -l * 4.4 / q.u[1] }, rope: { sy: max(.02, 1 - l * 4.4 / 5.1) } }; },
  meter(q) { const { WY, SY, OFF, FAR } = q.e, c = cos(q.a + WY + OFF / FAR); return { knob: { rot: q.a }, mark: c > .05 && { dx: 1.75 * (sin(q.a + WY) + SY) / q.u[0], sx: c / cos(WY + OFF / FAR) } }; },
  radio(q) { const s = q.m.down ? 1.1 : 1 + sin(q.t / .06) * .03 * min(1, q.v / 4), e = q.e, x = (q.m.tune == null ? -2.7 : -1.7 * sin((q.still ? 0 : q.m.tune) * .5)) * e.CY; /* 没拧过，指针还在刻度外面、喇叭右边，同网页 */ return { knob: { rot: q.a }, needle: { dx: x / q.u[0], dy: x * e.SY / e.CY * (e.EYE - 5.2) / e.FAR / q.u[1] }, horn: { sx: s, sy: s } }; },
  boat: q => ({ smoke: [0, 1, 2].map(i => { const u = (q.t * .3 + i / 3) % 1, s = (.4 + u) * (.7 + i * .3); return { dx: -u * 2.6 / q.u[0], dy: -u * 3.6 / q.u[1], sx: s, sy: s, alpha: .55 * (1 - u) }; }) }),
  seal: q => ({ stamp: { dy: -sin(q.m.d * PI) * 3.4 / q.u[1] } }),
  robot(q) {
    const { SY, CY, WY } = q.e, u = q.still ? 0 : min(1, q.v / 7), h = sin(q.t / .42) * u * .4, n = Math.round(h / .2) + 2, y = (n - 2) * .2 + WY, arm = i => ({ sy: cos(sin(q.t / .16 + i * PI) * u * .7) }), x0 = -CY - 1.85 * SY;
    const o = { key: { sy: (1.5 * abs(cos(q.a)) + 1.9) / 3.4 } /* 两个圈，转到侧面还剩一个圈那么高 */, left: arm(0), right: arm(1), eye: q.m.eye > .02 && [-1, 1].map(s => ({ dx: (s * cos(y) + 1.85 * sin(y) - x0) / q.u[0], sx: cos(y), alpha: q.m.eye * .8 })) }; for (let i = 0; i < 5; i++) o['head' + i] = i === n && {}; return o;
  },
  projector: q => ({ reel: { rot: q.a }, reel2: { rot: q.a }, beam: { alpha: 1 - (1 - q.m.beam) ** 2 } /* 光锥前后两层都亮 */ })
};
const LEAN = { boat: t => sin(t * 1.1) * .02, doll: t => -sin(t * 1.3) * .025 }, FILE = { reel2: 'reel' };
function draw(id, m, mv, o) {
  const v = o.view == null ? ROAD : o.view, P = VIEW[v][id]; if (!P) return { rot: 0, k: 1, layers: [] };
  const t = o.still ? 0 : o.t, q = { m: o.still ? { ...m, sw: 0, d: 0, kn: 0 } : m, mv, u: P.u, e: lens(id, v), t, a: o.still ? 0 : mv.a || 0, v: o.still ? 0 : abs(mv.v || 0), date: o.date, still: o.still }, how = HOW[id] ? HOW[id](q) : {}, layers = [];
  P.l.forEach(([n, x, y, w, px, py]) => { const h = how[n]; if (h === false) return; [].concat(h || {}).forEach(e => { if (e.alpha == null || e.alpha > .01) layers.push({ pic: 'o:' + id + '-' + (FILE[n] || n), x, y, w, px, py, ...e }); }); });
  return { rot: LEAN[id] && !o.still ? LEAN[id](t) : 0, k: id === 'gate' ? 1 - q.m.kn * .02 : 1, layers };
}
module.exports = { create, step, draw };
