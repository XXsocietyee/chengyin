/* 骰子的物理：抛、落、弹、滚、停，都是真的算，算到哪画到哪。两条横线中间和网页 proto/run/src/die.js 里那一段一字不差（test/heft.test.js 会比）。数和出处见 docs/delivery/dice-run/骰子物理的数.md */
const {clamp, VX, FC, INR, NUMF, dot, crs, qm, qi, qn, qv, qa, ang, frm, facing, READ} = require('./geom');
/* ==== 骰子的物理 ==== */
/* 正二十面体刚体。一格 1/240 秒；空中是精确的抛物线和不变的角速度，碰到的那一刻精确找出来，不会陷进地里。
   碰撞：几个角一起解，法向只推不拉，摩擦不超过 mu 倍，弹性只看撞得多快；还有很小的滚动阻力和立着转的阻力，都和压在地上的力成正比，所以是连续的。
   每一格算完核一次总能量（动 + 转 + 高度），多出来的一律扣掉。这里没有任何随机。
   坐标以镜头站的地方为原点：x 向右，y 向上，z 朝自己。网页 die.js 和小程序 sim.js 里这一段一字不差。 */
const FAST = 7, HZ = 240, H1 = 1 / HZ, REC = 2, VW = new Float64Array(36), GP = new Float64Array(12), CP = new Int8Array(48), CI = new Int8Array(48), CT = new Float64Array(48), LN = new Float64Array(48), LX = new Float64Array(48), LZ = new Float64Array(48);
/* o: {p, v, w, q, R, g, e0 e1 弹性, mu 摩擦, kr 滚动阻力, ks 立着转的阻力, walls:[[nx, nz, d]], on?} */
function body0(o) { const PL = [[0, 1, 0, 0]].concat(o.walls.map(w => [w[0], 0, w[1], w[2]])); return {o, PL, on: PL.map(p => p[0] * o.p[0] + p[1] * o.p[1] + p[2] * o.p[2] >= p[3] + o.R), x: Float64Array.of(...o.p, ...o.v, ...o.w, ...o.q), s: 0, k: 0, calm: 0, hit: [], top: [], over: false, loss: 0, buf: null}; }
const energy = (x, o) => (x[3] * x[3] + x[4] * x[4] + x[5] * x[5] + (x[6] * x[6] + x[7] * x[7] + x[8] * x[8]) * .2894 * o.R * o.R) / 2 + o.g * x[1];
function spinBy(x, t) { const wx = x[6], wy = x[7], wz = x[8], m = Math.sqrt(wx * wx + wy * wy + wz * wz); if (m < 1e-9) return; const s = Math.sin(m * t / 2) / m, a = wx * s, b = wy * s, c = wz * s, d = Math.cos(m * t / 2), X = x[9], Y = x[10], Z = x[11], W = x[12]; let q0 = d * X + a * W + b * Z - c * Y, q1 = d * Y - a * Z + b * W + c * X, q2 = d * Z + a * Y - b * X + c * W, q3 = d * W - a * X - b * Y - c * Z; const l = 1 / Math.sqrt(q0 * q0 + q1 * q1 + q2 * q2 + q3 * q3); x[9] = q0 * l; x[10] = q1 * l; x[11] = q2 * l; x[12] = q3 * l; }
function corners(x, R) { const X = x[9], Y = x[10], Z = x[11], W = x[12]; for (let i = 0; i < 12; i++) { const v = VX[i], a = v[0] * R, b = v[1] * R, d = v[2] * R, tx = 2 * (Y * d - Z * b), ty = 2 * (Z * a - X * d), tz = 2 * (X * b - Y * a); VW[i * 3] = a + W * tx + Y * tz - Z * ty; VW[i * 3 + 1] = b + W * ty + Z * tx - X * tz; VW[i * 3 + 2] = d + W * tz + X * ty - Y * tx; } }
const depth = (x, L) => { const g = L[0] * x[0] + L[1] * x[1] + L[2] * x[2] - L[3]; let m = 9; for (let i = 0; i < 12; i++) m = Math.min(m, g + L[0] * VW[i * 3] + L[1] * VW[i * 3 + 1] + L[2] * VW[i * 3 + 2]); return m; };
const fly = (x, g, t) => { x[0] += x[3] * t; x[1] += x[4] * t - g * t * t / 2; x[2] += x[5] * t; x[4] -= g * t; spinBy(x, t); };
/* 空中：永远从离地那一刻直接算到现在，一步跨过去和一格一格走，结果一位不差（往后算的那把和真放的那把才会停在同一面） */
const glide = (S, j) => { if (!S.ai) { S.ax = S.x.slice(); S.ai = 0; } S.ai += j; S.x.set(S.ax); fly(S.x, S.o.g, S.ai * H1); };
/* 碰着的几个角一起解。t：这一小段多长；hard：真撞上了（不是搁着）。回最大的一下法向冲量 */
function solve(S, n, t) {
  const o = S.o, x = S.x, I = .2894 * o.R * o.R; let sum = 0, big = 0; const w0 = Math.sqrt(x[6] * x[6] + x[8] * x[8]);   // 滚得慢，阻力跟着小：不会卡在棱上
  for (let c = 0; c < n; c++) LN[c] = LX[c] = LZ[c] = 0; let RX = 0, RY = 0, RZ = 0;
  for (let it = 0; it < 12; it++) {
    for (let c = 0; c < n; c++) {
      const L = S.PL[CP[c]], i = CI[c] * 3, nx = L[0], ny = L[1], nz = L[2], rx = VW[i], ry = VW[i + 1], rz = VW[i + 2], cx = ry * nz - rz * ny, cy = rz * nx - rx * nz, cz = rx * ny - ry * nx;
      let ux = x[3] + x[7] * rz - x[8] * ry, uy = x[4] + x[8] * rx - x[6] * rz, uz = x[5] + x[6] * ry - x[7] * rx, un = ux * nx + uy * ny + uz * nz, l = LN[c], d = (CT[c] - un) / (1 + (cx * cx + cy * cy + cz * cz) / I); LN[c] = Math.max(0, l + d); d = LN[c] - l;
      x[3] += nx * d; x[4] += ny * d; x[5] += nz * d; x[6] += cx * d / I; x[7] += cy * d / I; x[8] += cz * d / I;
      /* 摩擦：两个切向一起收在圆锥里 */
      ux = x[3] + x[7] * rz - x[8] * ry; uy = x[4] + x[8] * rx - x[6] * rz; uz = x[5] + x[6] * ry - x[7] * rx; un = ux * nx + uy * ny + uz * nz; const ax = ny ? 1 : 0, az = ny ? 0 : -nx, a2 = ny ? 0 : nz, by = ny ? 0 : 1, bz = ny ? 1 : 0;   // 切向 a = (ax 或 nz, 0, az)，b = 竖着（墙）或 z（地）
      const A0 = ny ? 1 : nz, A2 = ny ? 0 : -nx, ua = ux * A0 + uz * A2, ub = uy * by + uz * bz, ex = ry * A2, ey = rz * A0 - rx * A2, ez = -ry * A0, fx = ry * bz - rz * by, fy = -rx * bz, fz = rx * by, ka = 1 + (ex * ex + ey * ey + ez * ez) / I, kb = 1 + (fx * fx + fy * fy + fz * fz) / I;
      let pa = LX[c] - ua / ka, pb = LZ[c] - ub / kb; const m = Math.sqrt(pa * pa + pb * pb), M = o.mu * LN[c]; if (m > M) { const k = m ? M / m : 0; pa *= k; pb *= k; } const da = pa - LX[c], db = pb - LZ[c]; LX[c] = pa; LZ[c] = pb;
      x[3] += A0 * da; x[5] += A2 * da + bz * db; x[4] += by * db; x[6] += (ex * da + fx * db) / I; x[7] += (ey * da + fy * db) / I; x[8] += (ez * da + fz * db) / I;
    }
    sum = 0; for (let c = 0; c < n; c++) if (!CP[c]) sum += LN[c];
    if (sum) { let a = RX - x[6] * I, b = RZ - x[8] * I; const m = Math.sqrt(a * a + b * b), M = o.kr * sum * Math.min(1, w0 / 3); if (m > M) { a *= M / m; b *= M / m; } x[6] += (a - RX) / I; x[8] += (b - RZ) / I; RX = a; RZ = b; const y = Math.max(-o.ks * sum, Math.min(o.ks * sum, RY - x[7] * I)); x[7] += (y - RY) / I; RY = y; }
  }
  for (let c = 0; c < n; c++) big = Math.max(big, LN[c]); S.sum = sum; return big;
}
/* 走 n 格。once：撞到一下（听得见的那种）就停下来，回 true */
function run(S, n, once) {
  const o = S.o, x = S.x, R = o.R, g = o.g, B = S.buf; let struck = false;
  for (const e = S.s + n; S.s < e && !S.over && !struck; S.s++) {
    if (B && S.s % REC === 0) { const k = S.k++; B.Q.set(x.subarray(9, 13), k * 4); }
    if (!B && x[1] > R + 1) {   // 只是往后算：空中一步跨过去
      let t = (x[4] + Math.sqrt(x[4] * x[4] + 2 * g * (x[1] - R - .2))) / g; for (let c = 1; c < S.PL.length; c++) { const L = S.PL[c], d = L[0] * x[0] + L[2] * x[2] - L[3], u = -(L[0] * x[3] + L[2] * x[5]); if (S.on[c]) { t = d < R + .2 ? 0 : u > 0 ? Math.min(t, (d - R - .2) / u) : t; } else t = 0; }
      const j = Math.min(Math.floor(t * HZ) - 3, e - S.s - 1); if (j > 1) { if (x[4] > 0 && x[4] <= g * j * H1) S.top.push(x[1] + x[4] * x[4] / 2 / g); S.s += j; glide(S, j); }
    }
    let rem = H1, flat = 0, E0 = energy(x, o), J = 0, C = 0, V0 = 0; const up = x[4], y1 = x[1]; let free = false;
    for (let guard = 0; guard < 6 && rem > 1e-7; guard++) {
      let near = false; for (let c = 0; c < S.PL.length; c++) { const L = S.PL[c], d = L[0] * x[0] + L[1] * x[1] + L[2] * x[2] - L[3]; if (!S.on[c]) { if (d >= R) S.on[c] = true; continue; } if (d < R + .1 + Math.max(0, -(L[0] * x[3] + L[1] * x[4] + L[2] * x[5])) * rem) near = true; }
      if (!near) { if (guard) fly(x, g, rem); else { glide(S, 1); free = true; } break; }
      corners(x, R); let m = 0, soft = 0, hard = 0; const w2 = Math.sqrt(x[6] * x[6] + x[7] * x[7] + x[8] * x[8]) * R; flat = 0;
      for (let c = 0; c < S.PL.length; c++) { if (!S.on[c]) continue; const L = S.PL[c], d = L[0] * x[0] + L[1] * x[1] + L[2] * x[2] - L[3]; if (d > R + .2) continue; for (let i = 0; i < 12; i++) { const rx = VW[i * 3], ry = VW[i * 3 + 1], rz = VW[i * 3 + 2], gap = d + L[0] * rx + L[1] * ry + L[2] * rz; if (!c && gap < .02) flat++; const un = L[0] * (x[3] + x[7] * rz - x[8] * ry) + L[1] * (x[4] + x[8] * rx - x[6] * rz) + L[2] * (x[5] + x[6] * ry - x[7] * rx); if (gap > .004 + Math.max(0, -un) * rem * 1.1 + .02) continue; CP[m] = c; CI[m] = i; CT[m] = un; GP[m % 12] = 0; LN[m] = gap; if (gap < .004) { if (un < -o.vth) hard++; else if (un < o.vth) soft++; } m++; } }
      if (!soft && !hard) {   // 都没挨着：飞到碰上为止
        const x0 = x.slice(); fly(x, g, rem); corners(x, R); let lo = 0, hit = false; for (let c = 0; c < S.PL.length; c++) if (S.on[c] && depth(x, S.PL[c]) < -1e-9) hit = true; if (!hit || guard > 4) break;
        let hi = rem; for (let i = 0; i < 14; i++) { const t = (lo + hi) / 2; x.set(x0); fly(x, g, t); corners(x, R); let bad = false; for (let c = 0; c < S.PL.length; c++) if (S.on[c] && depth(x, S.PL[c]) < 0) bad = true; if (bad) hi = t; else lo = t; } x.set(x0); fly(x, g, lo); rem -= lo; if (!lo && guard > 3) { rem = 0; } corners(x, R);
        m = 0; for (let c = 0; c < S.PL.length; c++) { if (!S.on[c]) continue; const L = S.PL[c], d = L[0] * x[0] + L[1] * x[1] + L[2] * x[2] - L[3]; for (let i = 0; i < 12; i++) { const rx = VW[i * 3], ry = VW[i * 3 + 1], rz = VW[i * 3 + 2], gap = d + L[0] * rx + L[1] * ry + L[2] * rz; if (gap > .004) continue; const un = L[0] * (x[3] + x[7] * rz - x[8] * ry) + L[1] * (x[4] + x[8] * rx - x[6] * rz) + L[2] * (x[5] + x[6] * ry - x[7] * rx); CP[m] = c; CI[m] = i; CT[m] = un < -o.vth ? -un * bounce(o, -un, c) : 0; if (un < V0) { V0 = un; C = c; } m++; } }
        const K0 = energy(x, o), j = solve(S, m); damp(x, o, energy(x, o) - K0); if (j > J) J = j; continue;
      }
      /* 挨着地：先算这一小段的重力，再解，解完匀速走 */
      const E1 = energy(x, o); x[4] -= g * rem; for (let c = 0; c < m; c++) { const u = CT[c], gap = LN[c], L = S.PL[CP[c]]; if (u < V0) { V0 = u; C = CP[c]; } CT[c] = u < -o.vth && gap + u * rem < .001 ? -u * bounce(o, -u, CP[c]) : -gap / rem * (gap < 0 ? .3 : 1); }
      const j = solve(S, m); if (j > J) J = j; damp(x, o, energy(x, o) + g * x[4] * rem - E1); x[0] += x[3] * rem; x[1] += x[4] * rem; x[2] += x[5] * rem; spinBy(x, rem); break;
    }
    if (!free) S.ai = 0;
    S.gain = energy(x, o) - E0; if (S.gain > (S.worst || 0)) S.worst = S.gain / E0;
    if (up > 0 && x[4] <= 0) { corners(x, R); if (depth(x, S.PL[0]) > .02) S.top.push(y1); }   // 离着地、由升转落：这一下的最高点
    if (J > 2.4 && V0 < -2.4 && S.s - (S.last || -9) > 5) { S.hit.push({t: (S.s + 1) * H1, j: J, c: C, v: -V0, x: x[0], z: x[2]}); S.last = S.s; if (once) struck = true; }
    if (x[6] * x[6] + x[7] * x[7] + x[8] * x[8] > FAST * FAST) S.fast = S.s + 1;
    const sp = x[3] * x[3] + x[4] * x[4] + x[5] * x[5] + (x[6] * x[6] + x[7] * x[7] + x[8] * x[8]) * o.R * o.R; if (flat >= 3 && sp < .02) { if (++S.calm > 5) { S.over = true; lay(x, R); } } else S.calm = 0;
  }
  return struck;
}
const bounce = (o, u, c) => c ? .5 : Math.max(0, o.e0 + (o.e1 - o.e0) * Math.min(1, u / 45)) * Math.min(1, Math.max(0, (u - o.vth) / o.eu));
/* 多出来的能量从速度里扣回去 */
function damp(x, o, d) { if (d <= 0) return; const K = energy(x, o) - o.g * x[1]; if (K <= 0) return; const k = Math.sqrt(Math.max(0, 1 - d / K)); for (let i = 3; i < 9; i++) x[i] *= k; }

/* 停了：剩下那不到千分之几弧度的歪去掉，速度清零。以后一位小数都不变 */
function lay(x, R) { const q = [x[9], x[10], x[11], x[12]]; let b = null, m = 9; for (const f of FC) { const n = qv(q, f.n); if (n[1] < m) { m = n[1]; b = n; } } const s = Math.hypot(b[0], b[2]); if (s > 1e-12) { const Q = qn(qm(qa([b[2] / s, 0, -b[0] / s].map(v => v), Math.atan2(s, -b[1])), q)); const c = qv(Q, qv(qi(q), b))[1]; x.set(c < m ? Q : qn(qm(qa([-b[2] / s, 0, b[0] / s], Math.atan2(s, -b[1])), q)), 9); } x[1] = INR * R; for (let i = 3; i < 9; i++) x[i] = 0; }
const PLAN = {g: 90, mu: .38, e0: .7, e1: .43, kr: .16, ks: .08, vth: 1.5, eu: 10}, PUSH = 17;
/* 手推的那一小会儿：从手里这一刻的速度、转速，匀匀地加到出手的速度。PUSH 格，十四分之一秒 */
function push(x, v1, w1, n) { const t = H1; for (let i = 3; i < 6; i++) { const a = (v1[i - 3] - x[i]) / n, b = (w1[i - 3] - x[i + 3]) / n; x[i - 3] += (x[i] + a / 2) * t; x[i] += a; x[i + 3] += b; } spinBy(x, t); }
/* 出手：v 手指速度（像素/毫秒），没有就是点一下；x 手里那颗现在的状态；F 场子。力气只决定抛多高、转多快、往哪去 */
function launch(v, x, R, r, F, again) {
  const FLY = INR * R, sp = v ? Math.hypot(v[0], v[1]) : 0, tap = sp < .12, pw = tap ? .4 : clamp(sp / 2.6, .08, 1), T = PUSH * H1, g = PLAN.g, want = (tap ? 2.6 : 1.96 + 1.5 * pw) * 2 * R;
  const mid = F.aim, hw = Math.max(0, F.cam.w / 2 * mid / F.cam.f - R * 1.5), tx = tap ? 0 : clamp(v[0] * 1.6, -hw, hw), z = -mid;
  const H = Math.min(again ? 5.2 * R / 2.05 : want, F.cap(-x[2] + .8, pw, (x[0] + tx) / 2) - FLY), b = T / 2, c = x[1] + x[4] * T / 2 - FLY - H, up = g * (-b + Math.sqrt(Math.max(0, b * b - 2 * c / g))), air = up / g + Math.sqrt(2 * H / g), px = x[0] + x[3] * T / 2, pz = x[2] + x[5] * T / 2, vx = (tx - px) / (air + T / 2) * .8, vz = (z - pz) / (air + T / 2) * .55;
  const a = Math.atan2(vz, -vx) + (r() - .5) * 1.4, W = 10 + 4 * pw + r() * 2, y = (r() < .5 ? -1 : 1) * (.35 + .3 * r()), s = Math.sqrt(1 - y * y);
  return {power: pw, H: H / 2 / R, v: [vx, up, vz], w: [Math.sin(a) * W * s, W * y, Math.cos(a) * W * s]};
}
const lateral = (cam, d) => cam.w / 2 * d / cam.f;
/* 光看弹的那几下扣多少分，回 [第二下和越弹越高的, 一共的]。all：已经停了，后面不会再有 */
const hops = (h, loose, all) => { h = h.filter(y => y > .035); let c = 0, c2 = 0; for (let i = 1; i < h.length; i++) if (h[i] >= h[i - 1]) c += 6 * (1 + h[i] - h[i - 1]); const up = c; if (!loose) for (const [i, a, b, k, m] of [[1, .3, .6, 8, 1.5], [2, .1, .2, 14, 1]]) { if (!all && h.length <= i) break; const y = h[i] || 0, q = Math.max(0, a + .015 - y, y - b + .015) * k + (y < a || y > b ? m : 0); c += q; if (i === 1) c2 = q; } return [c2 + up, c]; };
/* 出手以前先看第二下：它只由出手定，飞出去就改不了；别的（第三下、歪几度、停哪）飞着还能再挑 */
const rank = (two, all, tiny) => tiny ? all : two + .55 * (all - two);
/* 停得好不好：0 分最好。每一下都要比前一下低；第二下、第三下在该有的高度；停在画里、不压别人那颗、有一面差不多正对着人 */
function judge(S, o, t0) {
  if (!S.over) return null;
  const R = o.R, FLY = INR * R, x = S.x, d = -x[2], h = S.top.map(y => (y - FLY) / 2 / R).filter(y => y > .035), off = (y, a, b) => Math.max(0, a - (y || 0), (y || 0) - b), T = S.s * H1 + (t0 || 0), half = lateral(o.cam, d) - R - 10 * d / o.cam.f, out = Math.max(0, o.zone.near - d, d - o.zone.far) + Math.max(0, Math.abs(x[0]) - half);
  let lap = 0, soft = 0; for (const a of o.avoid || []) { const k = o.cam.f / d, l = R * k + 6 - Math.hypot(x[0] * k - a.x, (o.cam.eye - FLY) * k - a.y); lap = Math.max(lap, a.r + l); soft = Math.max(soft, a.r + 40 + l); }
  const az = Math.atan2(-x[0], d), q = [x[9], x[10], x[11], x[12]]; eye = [Math.sin(az) * Math.cos(READ), Math.sin(READ), Math.cos(az) * Math.cos(READ)], face = facing(q, eye)[0], nf = qv(q, NUMF[face].n); let e = Math.atan2(nf[0], nf[2]) - az; e = Math.abs(nf[1] - 1 / 3) > .05 ? 1 : Math.atan2(Math.sin(e), Math.cos(e));
  const wall = S.hit.reduce((m, q) => m + (q.c ? 1 : 0), 0);
  const [two, hop] = hops(h, o.loose, true); return {two, score: hop + off(T, 2.05, 2.75) * 4 + (off(T, 2, 2.8) ? 1 : 0) + (out ? 2 + out * 2 : 0) + (lap ? 8 + lap * .1 : soft * .006) + Math.abs(e) * .5 + Math.max(0, Math.abs(e) - .4) * 5 + (o.pen == null ? 0 : Math.max(0, Math.abs(x[0] - o.pen) - .7 * R) * 3) + wall * (o.pen == null ? 1.5 : .1) + Math.abs(d - o.zone.mid) * .12, face, e, h, T, d, out, lap, eye, q};
}
const from = (o, x) => body0({...o, p: [x[0], x[1], x[2]], v: [x[3], x[4], x[5]], w: [x[6], x[7], x[8]], q: [x[9], x[10], x[11], x[12]]});

/* 宠物拨的那一下：爪子把它扶到一个角上，一拧，往上一送，松手。只有这时候才加力气 */
const FLICK = 28;
function twirl(x, R, r, F) { let k = 0, m = 9; corners(x, R); for (let i = 0; i < 12; i++) if (VW[i * 3 + 1] < m) { m = VW[i * 3 + 1]; k = i; } const a = r() * 6.283, l = .05 + .08 * r(), T = FLICK * H1, up = 24 + 4 * r(), air = 2 * up / PLAN.g + .1; return {corner: k, tilt: [Math.sin(l) * Math.cos(a), -Math.cos(l), Math.sin(l) * Math.sin(a)], v: [-x[0] / (air + T) * .6, up, (-F.aim - x[2]) / (air + T) * .6], w: [0, (r() < .5 ? -1 : 1) * (54 + 5 * r()), 0]}; }
function tip(x, l, n) { push(x, l.v, l.w, n); const q = [x[9], x[10], x[11], x[12]], a = qv(q, VX[l.corner]), c = crs(a, l.tilt), s = Math.hypot(...c); if (s > 1e-9) x.set(qn(qm(qa(c.map(v => v / s), Math.atan2(s, dot(a, l.tilt)) / n), q)), 9); }

/* 一把，从手指放开到停死。画出来的就是 live 这一份，走到哪算到哪，放的速度恒为 1；往后算的那些只用来挑出手的那一点点差别，挑完就扔。
   o: {v, x 手里那颗 [位置 3, 速度 3, 转速 3, 朝向 4], R, F 场子, avoid, r 随机, beat, now, launch? 自己给出手} */
function heft(o) {
  const {R, F, r, beat, now} = o, spec = {...PLAN, R, walls: F.walls, cam: F.cam, zone: F.zone, avoid: o.avoid, loose: o.loose, pen: F.pen}, GOOD = .55, MS = 2.6;
  let x = Float64Array.from(o.x), px = x.slice(), l = null, left = 0, live = null, mode = '', P = null, next = null, at = 0, acc = 0, n = null, face = null, S0 = [0, 0, 0, 1], topped = false, j0 = 0, j1 = 1, hi = 0, idx = 0, done = false, flicks = 0, reached = false, spun = false, slow = false, end = 0, clock = 0, plan = null, rec = null, buf = null;
  const log = {tried: 0, score: 0, hits: [], nudge: 0, flicks: 0};
  /* 出手：先把手推的那一段走到底，知道松手那一刻是什么样，马上开始挑。k：twist 宠物拧，push 手推 */
  const plot = (y, k) => { const tw = k === 'twist', q = tw ? twirl(y, R, r, F) : (o.launch && !flicks ? o.launch : launch)(flicks ? null : o.v, y, R, r, F, flicks), N = tw ? FLICK : PUSH, b = y.slice(); for (let i = N; i > 0; i--) tw ? tip(b, q, i) : push(b, q.v, q.w, i); return {k, l: q, base: b, n: N, tried: 0, best: null, cur: null, t0: N * H1, loose: o.loose || tw || flicks > 0}; };
  const begin = p => { live = plan = rec = face = next = null; topped = spun = slow = reached = false; j0 = hi = idx = 0; j1 = 1; P = p; l = p.l; left = p.n; mode = p.k; born = at; };
  /* 第 0 把就是原样；别的在松手那一下差一点点。已经飞出去的，只许差千分之四以内 */
  const vary = p => { const y = p.base.slice(), W = Math.hypot(y[6], y[7], y[8]), k = p.tiny ? .005 : p.k === 'twist' ? .05 : .5; if (p.tried || p.tiny) { for (let i = 6; i < 9; i++) y[i] += (r() - .5) * W * k; if (!p.tiny) { y[3] += (r() - .5) * 2.4; y[5] += (r() - .5) * 2.4; } } return y; };
  const seek = (p, ms) => {
    const z = now(), FLY = INR * R; let cap = 64; while (cap-- && p.tried < 600 && (!p.best || p.best.score > GOOD)) {
      if (!p.cur) { const y = vary(p); p.cur = from(spec, y); p.cur.x0 = y; } const c = p.cur; run(c, 40);
      if (p.best && rank(...hops(c.top.map(y => (y - FLY) / 2 / R), p.loose), p.tiny) >= p.best.rank) { p.tried++; p.cur = null; }   // 光这几下就已经不如手上那把，不用往下算
      else if (c.over || c.s > HZ * 6) { p.tried++; const j = judge(c, {...spec, loose: p.loose}, p.t0); const v = j && rank(j.two, j.score, p.tiny); if (j && (!p.best || v < p.best.rank)) p.best = {...j, rank: v, x0: c.x0, s: c.s, fast: c.fast || 0}; p.cur = null; }
      if (now() - z > ms) break;
    }
  };
  const take = b => { const keep = live; plan = b; live = from(spec, b.x0); live.s = at; if (keep) { live.top = keep.top.slice(); } end = at + b.s; plan.fast = at + b.fast; log.score = b.score; rec = null; if (face) label(); };
  /* 编号换一套等价的：物理上停在朝人的那一面，写着的就是 n */
  const label = () => { const q = plan.q, f = NUMF[plan.face], up = [0, 1, 2].map(z => qm(qa(f.n, z * Math.PI * 2 / 3), frm(f))).sort((a, b) => qv(qm(q, b), [0, 1, 0])[1] - qv(qm(q, a), [0, 1, 0])[1])[0]; S0 = qm(up, qi(frm(NUMF[n]))); face = n; };
  /* 选定以后把后面的朝向记下来，分几帧记完：灯、快停那一声要知道还剩多少 */
  const note = ms => {
    if (!rec) { buf = buf || {Q: new Float32Array(4 * 900)}; rec = from(spec, plan.x0); rec.buf = buf; } if (rec.ready) return;
    const z = now(); while (!rec.over && rec.k < 890) { run(rec, 60); if (now() - z > ms) return; }
    const N = rec.k, Q = buf.Q, qt = i => [Q[i * 4], Q[i * 4 + 1], Q[i * 4 + 2], Q[i * 4 + 3]], top = facing(qt(N - 1), [0, 1, 0])[0]; let turn = 0; for (let i = N - 2; i > 0; i--) if (facing(qt(i), [0, 1, 0])[0] !== top) { turn = i; break; }
    const a = rec.rem = new Float32Array(N); for (let i = N - 2; i >= 0; i--) a[i] = a[i + 1] + ang(qt(i), qt(i + 1)); rec.turn = turn; rec.before = qt(Math.max(0, turn - 26)); rec.mid = qt(turn); rec.ready = true;
  };
  let at0 = 0, born = 0;
  const hits = (P0) => { const H = live.hit; while (idx < H.length) { const h = H[idx++]; if (!j0) { if (h.c && !hi) { beat('hit', {i: hi++, k: .5, wall: true, x: h.x, z: h.z, v: h.v}); continue; } j0 = h.j; } j1 = Math.min(j1, h.j / j0); log.hits.push([clock, h.j]); beat('hit', {i: hi++, k: j1, wall: h.c > 0, x: h.x, z: h.z, v: h.v}); } };
  /* 结果没到：下一把（宠物拨）从哪一刻、什么样子接，现在就知道，趁等的时候先挑好 */
  const ahead = go => { const k = n == null ? 'twist' : 'push'; if (!next || next.k !== k) { const y = go ? x : (() => { const q = from(spec, plan.x0); run(q, Math.max(0, due() + 1 - at0)); return q.x; })(); flicks++; next = plot(y, k); flicks--; } else if (!go) seek(next, MS); };
  /* 转得慢下来、眼看要停了：这时候就该拨，不等它停死 */
  const due = () => Math.min(end - 26, Math.max(plan.fast + 50, at0 + 60));
  const judge0 = {score: 99, s: HZ * 3, fast: 0, face: 0};
  const one = () => {   // 走一格
    px.set(x); at++;
    if (mode === 'push' || mode === 'twist') {
      mode === 'twist' ? tip(x, l, left) : push(x, l.v, l.w, left); if (--left) return; if (!P.best) seek(P, 25);
      const b = P.best || {...judge0, x0: P.base.slice()}; at0 = at; log.tried += P.tried; mode = mode === 'twist' ? 'plan' : 'fly'; take(b); x.set(live.x); P = null; return;
    }
    const up = live.x[4]; run(live, 1); x.set(live.x);
    if (!topped && up > 0 && live.x[4] <= 0) { topped = true; beat('top', {}); if (n != null) label(); }
    hits();
    if (mode === 'fly') {
      const y = x[1] - R, u = x[4], T = y > .3 ? (u + Math.sqrt(u * u + 2 * PLAN.g * (y - .2))) / PLAN.g * HZ : 0;   // 离第一次磕地最少还有几格
      if (P && at === P.at) { if (P.best && P.best.score < plan.score - .05) { at0 = at; log.nudge = Math.max(log.nudge, Math.hypot(...[6, 7, 8].map(i => P.best.x0[i] - x[i])) / Math.hypot(x[6], x[7], x[8])); take(P.best); x.set(live.x); } log.tried += P.tried; P = null; }
      if (!P) { const j = Math.floor(Math.min(36, T - 3)); if (plan.score <= GOOD || j < 6) mode = 'plan'; else { const b = x.slice(); fly(b, PLAN.g, j * H1); P = {tiny: true, base: b, at: at + j, best: null, cur: null, tried: 0, t0: (at - born + j) * H1, loose: o.loose || flicks > 0}; } }
    }
  };
  begin(plot(x, 'push'));
  return {
    log, get l() { return l; }, get x() { return x; }, get done() { return done; }, get face() { return face; }, get n() { return n; }, get mode() { return mode; }, get live() { return live; }, get plan() { return plan; }, get S0() { return S0; },
    num(k) { if (n == null) n = k; },
    /* 还要转多少弧度、还有几秒停住 */
    rem() { if (!rec || !rec.ready || !face) return 9; const i = (at - at0 - 1 + acc) / REC, a = Math.max(0, Math.min(rec.k - 1, i)), b = Math.floor(a), c = Math.min(rec.k - 1, b + 1); return rec.rem[b] + (rec.rem[c] - rec.rem[b]) * (a - b); }, get left() { return plan && mode === 'plan' && face ? Math.max(0, (end - at - acc) * H1) : 9; },
    near() { const f = q => facing(qm(q, S0), plan.eye), a = f(rec.before), b = f(rec.mid); return [...new Set([a[0], b[0], b[1], n])].filter(v => v !== n).slice(0, 2).concat(n); },
    /* 直接到停住 */
    skip() { while (!live) one(); if (n == null) return false; if (!plan.eye ) return false; mode = 'plan'; P = null; label(); run(live, 4000); x.set(live.x); px.set(x); acc = 0; done = true; return true; },
    step(dt) {
      if (done) return; clock += dt; if (P) seek(P, MS); else if (mode === 'plan' && plan.eye) { if (!rec || !rec.ready) note(MS); else if (!face) ahead(); }
      acc += dt * HZ; while (acc >= 1 && !done) {
        acc--; one(); if (mode !== 'plan' || !live) continue;
        if (n != null && !face && (at <= plan.fast || x[6] * x[6] + x[7] * x[7] + x[8] * x[8] > FAST * FAST) && plan.eye) label();
        if (l.corner != null && !spun && hi && Math.abs(x[7]) > 40 && x[1] < R + .5) { spun = true; beat('spin', {}); }
        if (face && !slow && rec && rec.ready && at - at0 >= (rec.turn - 36) * REC && end - at < 170) { slow = true; beat('slow', {near: this.near()}); }
        if (!face) { if (!reached && due() - at < 90) { reached = true; beat('reach', {ms: Math.max(0, due() - at) * H1 * 1000}); } if (at > due() || live.over) { flicks++; log.flicks++; beat('flick', {}); ahead(true); begin(next); continue; } }
        if (live.over) { px.set(x); acc = 0; if (face) done = true; }
      }
    },
    /* 这一刻画在哪、什么朝向 */
    pose() { const p = [0, 1, 2].map(i => px[i] + (x[i] - px[i]) * acc), a = px.subarray(9), b = x.subarray(9), sg = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1, q = qn([0, 1, 2, 3].map(i => a[i] + (b[i] * sg - a[i]) * acc)); return [p, S0 ? qm(q, S0) : q]; }
  };
}
/* 最低那个角离地多高：量的时候用 */
const low = (x, R) => { corners(x, R); return depth(x, [0, 1, 0, 0]); };
const lowAt = (x, R) => { corners(x, R); let k = 0; for (let i = 1; i < 12; i++) if (VW[i * 3 + 1] < VW[k * 3 + 1]) k = i; return [VW[k * 3], VW[k * 3 + 1], VW[k * 3 + 2]]; };
/* ==== 物理到这里 ==== */
/* 放图的那种（run-die-film）用：给一个想停的点，回最近的合格的点。整颗都在画里，两边留白，不压到别人那颗 */
function spot(o, x, d, y) {
  const R = o.R, half = q => lateral(o.cam, q) - R - 40 * q / o.cam.f, lap = (p, q) => { let m = 0; if (o.avoid) { const k = o.cam.f / q, X = p * k, Y = (o.cam.eye - y) * k; for (const a of o.avoid) m = Math.max(m, a.r + R * k + 6 - Math.hypot(X - a.x, Y - a.y)); } return m; };
  let d1 = clamp(d, o.zone.near, o.zone.far), x1 = clamp(x, -half(d1), half(d1));
  if (lap(x1, d1) > 0) { let bd = 1e9, bx = x1, bz = d1; for (let j = 0; j <= 16; j++) for (let i = 0; i <= 16; i++) { const q = o.zone.near + (o.zone.far - o.zone.near) * j / 16, h = half(q), p = -h + 2 * h * i / 16, m = Math.hypot(p - x, q - d) + lap(p, q) * 9; if (m < bd) { bd = m; bx = p; bz = q; } } x1 = bx; d1 = bz; }
  return {x: x1, d: d1, lap: lap(x1, d1), out: Math.hypot(x1 - x, d1 - d)};
}
module.exports = {heft, launch, judge, energy, body0, run, spot, low, lowAt, PLAN};
