/* 出手表（die.js 里的 BOOK）怎么挑出来的：从最高点那一刻随便给朝向、转速、横着的速度，用同一套物理算到停，合格的留下。物理的数一改就要重挑。
   node heft-pick.js <种子> <第几档 0～6> → 一行 JSON，每条 11 个整数。每档要 12 条，单双各六：双数偏一边（左右翻过来还能用），单数走正中。3.2、3.46 两档难挑，多换几个种子
   合格：一下比一下低；第二下 0.36～0.56 颗（最高两档到 0.585），第三下 0.118～0.182；总长 2.12～2.7 秒；停得离正面 0.22 弧度以内；初始差千万分之一也停在同一面 */
const D = require('./heft').web(), {rng, qn, facing, INR, NUMF, qv} = D, READ = .36, R = 2.05, FL = INR * R, TOPS = [1.27, 2.1, 2.35, 2.6, 2.9, 3.2, 3.46], [,, seed = 1, b = 3] = process.argv, B = +b, H = TOPS[B], r = rng(+seed * 977 + B * 131), o = [], up = Math.sqrt(2 * H * 4.1 / D.PLAN.g) + .055;
const go = (q, w, v, e) => { const S = D.body0({...D.PLAN, R, walls: [], p: [0, FL + H * 4.1, 0], v: [v[0] / 10, 0, v[1] / 10], w: w.map(k => k / 10 * (1 + e)), q: qn(q.map(k => k / 1000))}); D.run(S, 840); if (!S.over) return null; const x = S.x, Q = [x[9], x[10], x[11], x[12]], f = facing(Q, [0, Math.sin(READ), Math.cos(READ)])[0], n = qv(Q, NUMF[f].n); return {h: S.top.map(y => (y - FL) / 4.1), T: S.s / 240, x: x[0], z: x[2], f, e: Math.atan2(n[0], n[2]), lo: n[1]}; };
for (let k = 0; o.length < 12 && k < 110000; k++) {
  const q = qn([r() - .5, r() - .5, r() - .5, r() - .5]).map(v => Math.round(v * 1000)), W = 9 + 3 * B / 6 + r() * 4, a = r() * 6.283, y = (r() < .5 ? -1 : 1) * (.3 + .4 * r()), s = Math.sqrt(1 - y * y), w = [Math.cos(a) * W * s, W * y, Math.sin(a) * W * s].map(v => Math.round(v * 10)), v = [(r() - .5) * 8, -1.5 - r() * 3.5].map(v => Math.round(v * 10)); if (o.length % 2 === 0) v[0] = Math.round((r() - .5) * 20);
  const c = go(q, w, v, 0); if (!c) continue; const h = [H].concat(c.h.filter(y => y > .03)), T = c.T + up, X = c.x + v[0] / 10 * up, Z = c.z + v[1] / 10 * up;
  if (!h.every((y, i) => !i || y < h[i - 1] - .012) || B && !(h[1] > .36 && h[1] < (B > 4 ? .585 : .56) && h[2] > .118 && h[2] < .182) || T < (B ? 2.12 : 1.4) || T > 2.7 || Math.abs(c.lo - 1 / 3) > .05 || Math.abs(c.e) > .22 || Z > -.4 || Z < -5 || Math.abs(X) > 5.5 || (o.length % 2 ? Math.abs(X) > 1.6 : Math.abs(X) < 1.8)) continue;
  if ([1e-7, -1e-7, 3e-7].every(e => { const d = go(q, w, v, e); return d && d.f === c.f && Math.abs(d.x - c.x) < .02 && d.h.length === c.h.length; })) o.push([...q, ...w, ...v, Math.round(c.x * 10), Math.round(c.z * 10)]);
}
console.log(JSON.stringify(o));
