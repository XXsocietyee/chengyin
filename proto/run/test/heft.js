/* 骰子的物理：200 把（点、轻甩、用力甩、斜甩 × 屏宽 320/390/430 × 有没有对手那颗），逐格量。node 里跑网页真的在用的那份 die.js。
   node heft.js [从第几把] [到第几把] [结果几秒到，0 是出手前就有] → 每一把一行 JSON 写到 $OUT，再打一张表；有一条不合格就退出码 1。
   MSX=毫秒：假装每算 40 格要这么久，用来看慢手机上会怎样。小程序 run-die/test/heft.test.js 用同一份量法（measure） */
const fs = require('fs'), path = require('path');
function web() { const src = fs.readFileSync(process.env.DIE || path.join(__dirname, '../src/die.js'), 'utf8'); return new Function('clamp', 'document', 'window', 'performance', src + ';return DIE._')((v, a, b) => Math.min(b, Math.max(a, v)), {}, {}, performance); }
const SIZE = [[320, 568], [390, 844], [430, 932]], KIND = [['点', null], ['轻甩', [.15, -.55]], ['用力甩', [.3, -2.6]], ['斜甩', [1.6, -1.4]]];
function view(W, H) { const f = 603 * Math.max(.72, H / 844), Y = r => 200 + (H - 350) * r, hz = Y(.1), dist = y => 9.6 * f / Math.max(8, y - hz); return {W, H, f, Y, hz, dist, D: dist(Y(.93)), X: {f: () => f, W: () => W, H: () => H, hz: () => hz, Y}}; }
/* D：{heft, body0?, energy, field(view), facing, rng, qn, INR, RAD, PLAN}。一把量到底 */
function measure(D, i, late) {
  const {heft, energy, facing, INR, RAD: R, PLAN} = D, r = D.rng(1000 + i * 7919), V = view(...SIZE[i % 3]), [name, v] = KIND[Math.floor(i / 3) % 4], n = 1 + i % 20, F = D.field(V), FL = INR * R, Rd = V.dist(V.Y(.4)) - 5, k = V.f / Rd, rival = Math.floor(i / 12) % 2, q = D.qn([r() - .5, r() - .5, r() - .5, r() - .5]);
  const avoid = rival ? [{x: V.W * .25, y: (9.6 - FL * 1.34) * k, r: R * 1.34 * k}] : [], x0 = [v ? (r() - .5) * 2 : 0, v ? FL + 1 + r() * 4 : FL, -V.D, v ? v[0] * 15 : 0, v ? -v[1] * 15 : 0, 0, v ? r() * 6 - 3 : 0, 0, v ? r() * 6 - 3 : 0, ...q];
  const beats = [], slips = [], tops = [[]], slow = Number(process.env.MSX || 0); let fake = 0, t = 0, out = {i, name, w: V.W, rival, n, late, gainE: 0, spin: 0, para: 0, sink: 0, side: 0, bar: 0, nook: 99, slip: 0, jump: 0};
  let step0 = 0; const now = () => step0 % 4 ? (fake += 1e6) : slow ? (fake += slow) : performance.now(), H = heft({v, x: x0, R, F, avoid, r, now, beat: (a, d) => { beats.push([a, t, d]); if (a === 'flick') tops.push([]); }}); if (!late) H.num(n);
  const st = H.step.bind(H), DT = 1 / 240; let px = Float64Array.from(H.x), was = H.mode;
  /* 每次只走一格，这样逐格都看得见；往后算的时间照 60 帧给：四格里只有一格有 3 毫秒可用 */
  while (!H.done && t < 45) {
    step0++;    if (late && H.n == null && t >= late) H.num(n); st(DT + 1e-12); t += DT; const x = H.x, m = H.mode, hand = m === 'push' || m === 'twist' || was === 'push' || was === 'twist'; was = m;
    const p = D.low(x, R);   // 最低那个角离地多高
    if (!hand) {
      const e0 = energy(px, {R, g: PLAN.g}), e1 = energy(x, {R, g: PLAN.g}); out.gainE = Math.max(out.gainE, (e1 - e0) / e0);
      const w0 = Math.hypot(px[6], px[7], px[8]), free = p > .12 && x[3] === px[3] && x[5] === px[5] && Math.abs(x[4] - px[4] + PLAN.g * DT) < 1e-6; if (free && w0 > .1) { out.spin = Math.max(out.spin, Math.hypot(x[6] - px[6], x[7] - px[7], x[8] - px[8]) / w0); out.para = Math.max(out.para, Math.abs(x[1] - px[1] - px[4] * DT + PLAN.g * DT * DT / 2)); }
      out.sink = Math.min(out.sink, p); if (px[4] > 0 && x[4] <= 0 && p > .02) tops[tops.length - 1].push((px[1] - FL) / 2 / R);   // 离着地、由升转落的那一格就是这一下的最高点
    }
    if (!hand && Math.abs(p) < .004) { const c = D.lowAt(x, R), sx = x[3] + x[7] * c[2] - x[8] * c[1], sz = x[5] + x[6] * c[1] - x[7] * c[0], sp = Math.hypot(x[3], x[5]); slips.push([t, Math.hypot(sx, sz), sp]); }
    out.jump = Math.max(out.jump, Math.hypot(x[0] - px[0], x[1] - px[1], x[2] - px[2]));
    const d = -x[2], pull = D.pullBack(H.l.power) * (1 - Math.exp(-5 * t)); out.side = Math.max(out.side, Math.abs(x[0]) + R - V.W / 2 * d / V.f); if (tops.length === 1 && !tops[0].length) { const m = V.f / (d + pull), y = V.hz - (x[1] + R * .95 - 9.6) * m; out.bar = Math.min(out.bar || 999, y); if (y < 80) out.nook = Math.min(out.nook, 81 * V.W / 390 - Math.abs(x[0]) * m - R * m); } px.set(x);
  }
  const x = H.x, z = x.slice(); for (let j = 0; j < 240; j++) st(1 / 60); out.same = H.plan.q.every((v, j) => v === z[9 + j]); out.moved = Math.max(...z.map((a, j) => Math.abs(a - H.x[j]))); const [P, Q] = H.pose(), az = Math.atan2(-P[0], -P[2]), eye = [Math.sin(az) * Math.cos(.36), Math.sin(.36), Math.cos(az) * Math.cos(.36)]; out.face = facing(Q, eye)[0]; out.flat = Math.abs(D.low(x, R)) + Math.abs(P[1] - FL);
  const d = -P[2], kk = V.f / d, a = avoid[0]; out.lap = a ? a.r + R * kk - Math.hypot(P[0] * kk - a.x, (9.6 - FL) * kk - a.y) : -99; out.edge = V.W / 2 - (Math.abs(P[0]) + R) * kk; out.d = d - V.D; out.y = V.hz + (9.6 - FL) * kk; out.T = t; out.done = H.done; out.score = H.plan.score; out.tried = H.log.tried; out.nudge = H.log.nudge; out.flicks = H.log.flicks; out.wait = late ? t - late : 0;
  { const a = slips.filter(q => q[0] > t - .45 && q[2] > .5).map(q => q[1]).sort((a, b) => a - b); out.slip = a.length ? a[a.length >> 1] : 0; }   // 最后贴地滚的那一段，触地点在地上滑多快（世界单位/秒，一颗骰子 4.1）
  out.gap = (H.l.gap || 0) * 57.3; out.air = (beats.find(b => b[0] === 'hit') || [0, 0])[1]; out.k = beats.filter(b => b[0] === 'hit').map(b => b[2].k); out.beats = beats.map(b => b[0]); out.yaw = H.plan.e * 57.3;
  out.tops = tops.map(a => a.filter(y => y > .035)); out.mono = out.tops.every(a => a.every((y, j) => !j || y < a[j - 1])); return out;
}
/* 照 60 帧放一把，每帧花几毫秒 */
function frames(D, i, late) { const r = D.rng(77 + i), V = view(...SIZE[i % 3]), F = D.field(V), v = KIND[i % 4][1], H = D.heft({v, x: [0, v ? 4 : D.INR * D.RAD, -V.D, 0, v ? -v[1] * 15 : 0, 0, 0, 0, 0, ...D.qn([r() - .5, r() - .5, r() - .5, r() - .5])], R: D.RAD, F, avoid: [], r, now: () => performance.now(), beat() {}}), o = []; let t = 0; if (!late) H.num(1 + i % 20); while (!H.done && t < 20) { if (t >= late) H.num(1 + i % 20); const a = performance.now(); H.step(1 / 60); H.pose(); o.push(performance.now() - a); t += 1 / 60; } return o; }
const stat = a => { a = a.filter(Number.isFinite).sort((x, y) => x - y); return a.length ? {中间: +a[a.length >> 1].toFixed(3), 最小: +a[0].toFixed(3), 最大: +a[a.length - 1].toFixed(3)} : {}; };
const CHECK = [['停下来了', q => q.done], ['后一下比前一下低', q => q.mono], ['每格总能量不增（容差 0.1%）', q => q.gainE < .001], ['空中转速不变（<1%）', q => q.spin < .01], ['空中是抛物线', q => q.para < 1e-3], ['停稳以后一位小数都不动', q => q.moved === 0], ['往后算的和真放的停在同一处，一位不差', q => q.same], ['平平贴着地', q => q.flat < 1e-6], ['不穿地（2% 颗以内）', q => q.sink > -.08], ['不出屏', q => q.edge > 0 && q.side < .3], ['不压对手那颗', q => q.lap < 0], ['正对玩家那面 = n', q => q.face === q.n], ['不压顶栏（低于状态栏；高过按钮那一行时从两头按钮中间过）', q => q.bar > 46 && q.nook > 0], ['一格挪不超过 0.3', q => q.jump < .3]];
const RANGE = [['最高点 2～3.5 颗', q => q.tops[0][0], 2, 3.5], ['第二下 0.3～0.6 颗', q => q.tops[0][1] || 0, .3, .6], ['第三下 0.1～0.2 颗', q => q.tops[0][2] || 0, .1, .2], ['从出手到停 2～2.8 秒', q => q.T, 2, 2.8], ['空中（秒）', q => q.air, .8, 1.3], ['正面偏几度', q => Math.abs(q.yaw), 0, 90], ['贴地滚时触地点滑多快', q => q.slip, 0, .3], ['停在多远', q => q.d, -9, 99], ['试了几把', q => q.tried, 0, 1e9], ['空中那一点差别（%）', q => q.nudge * 100, 0, 1]];
function report(all) { let bad = 0; for (const [t, f] of CHECK) { const no = all.filter(q => !f(q)); bad += no.length; console.log(no.length ? '不过' : '过  ', t, `${all.length - no.length}/${all.length}`, no.slice(0, 5).map(q => `#${q.i}`).join(' ')); } if (!all[0].late) for (const [t, f, a, b] of RANGE) { const v = all.map(f), k = v.filter(y => y >= a - 1e-3 && y <= b + 1e-3).length; console.log('  ', t, JSON.stringify(stat(v)), `在范围里 ${k}/${v.length}`); } else console.log('   结果到了以后还要几秒', JSON.stringify(stat(all.map(q => q.wait))), '拨了几次', JSON.stringify(stat(all.map(q => q.flicks))), '总共几秒', JSON.stringify(stat(all.map(q => q.T)))); return bad; }
module.exports = {web, view, measure, frames, report, CHECK, RANGE, stat, KIND, SIZE};
if (require.main === module) {
  const D = web(), F0 = D.field; D.field = V => F0(V.X, {D: V.D}); const [, , a = 0, b = 200, late = 0] = process.argv, all = []; for (let i = +a; i < +b; i++) all.push(measure(D, i, +late)); if (process.env.OUT) fs.writeFileSync(process.env.OUT, all.map(q => JSON.stringify(q)).join('\n') + '\n'); const no = report(all);
  if (+a === 0 && !+late) { const f = []; frames(D, 0, 0); for (let i = 1; i < 25; i++) f.push(...frames(D, i, i % 3 ? 0 : 3)); f.sort((x, y) => x - y); console.log('   每帧算多久（毫秒，24 把，含等结果的）', JSON.stringify({中间: +f[f.length >> 1].toFixed(2), 百分之99: +f[f.length * .99 | 0].toFixed(2), 最大: +f[f.length - 1].toFixed(2), 超过4毫秒的帧: f.filter(q => q > 4).length + '/' + f.length})); }
  process.exit(no ? 1 : 0);
}
