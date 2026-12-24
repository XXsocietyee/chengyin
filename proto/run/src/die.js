/* 骰子这一颗：长什么样、怎么被拎起来、怎么滚、停下以后怎么亮。【骰子组】
   DIE.make(X, {D, hidden, luck}) → 玩家那颗的把手；DIE.rest(X, {n, d, x, scale}) → 放在地上的一颗（阿蓬的）。dice.js 和 win.js 只通过口子用它，不碰里面。
   给 dice.js / 23 号的口子（名字定了不改）。throw(v, n, onBeat) 里 onBeat(名字, 数)：
     throw {power 0..1, up 出手时往上的速度}   top {} 到最高点   settle {n, at} 停稳
     hit {i 第几下（从 0 起）, k 这一下的力 0..1（第一下 1，按真实冲量算，后面只会更小）, wall 是不是撞边, x, z 世界坐标, v 撞上去那一刻的速度}
     reach {ms} 宠物该伸手了，ms 毫秒以后碰到
     spin {} 结果没到，立在一个角上转起来了   flick {} 宠物碰到它、又抛起来的那一刻（之后的 hit 从 i=0、k=1 重新数）
     body.lift 每一帧离地几颗高（一颗 = 2R，贴地是 0，手里拎着也算）
   口子：pos r home show spin carry throw(v, n, onBeat) glow(true/false/null/'crit'/'luck') luck(0~5, {ms, burn}) turn(0~5, {ms}) face(字, {ms}) heat(0~1) at() reset step free */
const DIE = (() => {
  /* ---------- 滚动：真的算，算到哪画到哪 ----------
     正二十面体刚体，十二个角逐个碰地、碰边，放的速度恒为 1，停了就不动。往后算好多把，只用来挑出手那一点点差别；中途没有任何一下硬扭、硬挪。
     终点数不参与计算：二十面体转一个对称角度外形完全一样，所以飞到最高、转得最快的时候换一套等价的编号，朝玩家那一面就是 n。 */
  const PHI = (1 + Math.sqrt(5)) / 2;
  const VX = (() => { const o = [], L = Math.hypot(1, PHI); for (const a of [1, -1]) for (const b of [PHI, -PHI]) { o.push([0, a / L, b / L], [a / L, b / L, 0], [b / L, 0, a / L]); } return o; })();
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], nrm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const CAP = 0, FC = (() => { const E = 2 / Math.hypot(1, PHI) + 1e-6, near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < E, o = []; for (let i = 0; i < 12; i++) for (let j = i + 1; j < 12; j++) if (near(VX[i], VX[j])) for (let k = j + 1; k < 12; k++) if (near(VX[i], VX[k]) && near(VX[j], VX[k])) { const m = [0, 1, 2].map(q => (VX[i][q] + VX[j][q] + VX[k][q]) / 3), n = nrm(m); let v = [i, j, k]; if (dot(crs([0, 1, 2].map(q => VX[j][q] - VX[i][q]), [0, 1, 2].map(q => VX[k][q] - VX[i][q])), n) < 0) v = [i, k, j]; o.push({v, n, num: 0}); } /* 1～5 围着同一个角排开，像一朵五瓣花（幸运一颗一颗点亮它）；对面两两相加还是 21 */
    const ax = nrm(VX[CAP]), e1 = nrm(crs(ax, [.3, .5, .8])), e2 = crs(ax, e1), opp = a => o.find(q => dot(q.n, a.n) < -.99); o.filter(f => f.v.includes(CAP)).sort((a, b) => Math.atan2(dot(b.n, e2), dot(b.n, e1)) - Math.atan2(dot(a.n, e2), dot(a.n, e1))).forEach((f, i) => { f.num = i + 1; opp(f).num = 20 - i; }); let lo = 6; o.forEach(a => { if (a.num) return; a.num = lo % 2 ? lo : 21 - lo; opp(a).num = 21 - a.num; lo++; }); return o; })();
  const INR = dot(VX[FC[0].v[0]], FC[0].n), NUMF = []; FC.forEach(f => { NUMF[f.num] = f; f.up = nrm([0, 1, 2].map(q => VX[f.v[0]][q] - f.n[q] * INR)); });
  const qm = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]], qi = q => [-q[0], -q[1], -q[2], q[3]], qn = q => { const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1; return [q[0] / l, q[1] / l, q[2] / l, q[3] / l]; };
  const qv = (q, v) => { const [x, y, z, w] = q, tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]); return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx]; };
  const qa = (ax, a) => { const s = Math.sin(a / 2); return [ax[0] * s, ax[1] * s, ax[2] * s, Math.cos(a / 2)]; };
  const qb = (r, u, n) => { const m00 = r[0], m10 = r[1], m20 = r[2], m01 = u[0], m11 = u[1], m21 = u[2], m02 = n[0], m12 = n[1], m22 = n[2], t = m00 + m11 + m22; let s; if (t > 0) { s = Math.sqrt(t + 1) * 2; return [(m21 - m12) / s, (m02 - m20) / s, (m10 - m01) / s, s / 4]; } if (m00 > m11 && m00 > m22) { s = Math.sqrt(1 + m00 - m11 - m22) * 2; return [s / 4, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s]; } if (m11 > m22) { s = Math.sqrt(1 + m11 - m00 - m22) * 2; return [(m01 + m10) / s, s / 4, (m12 + m21) / s, (m02 - m20) / s]; } s = Math.sqrt(1 + m22 - m00 - m11) * 2; return [(m02 + m20) / s, (m12 + m21) / s, s / 4, (m10 - m01) / s]; };
  const ang = (a, b) => 2 * Math.acos(Math.min(1, Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3])));
  const frm = f => qb(crs(f.up, f.n), f.up, f.n);                                   // 某一面自己的坐标架
  /* 平放在地上时，正对着玩家的不是朝天那一面，是侧面一圈里法线离地 19.47 度的那几面：从人的高度看过去几乎是正脸，数字最大、最清楚。算点数就算这一面，亮的也是这一面 */
  const TILT = Math.asin(1 / 3), READ = .36, turnTo = (u, v) => { const c = crs(u, v), s = Math.hypot(...c), d = dot(u, v); return s < 1e-9 ? (d > 0 ? [0, 0, 0, 1] : qa([1, 0, 0], Math.PI)) : qa(nrm(c), Math.atan2(s, d)); };
  /* 平放、第 num 面朝着玩家时的朝向；az = 玩家在骰子的哪个方向；side 决定数字往哪边歪那二十来度 */
  const pose = (num, az, side) => { const f = NUMF[num]; let best = null, bs = -9; FC.forEach(d => { if (Math.abs(dot(d.n, f.n) + 1 / 3) > .02) return; const q = turnTo(d.n, [0, -1, 0]), n = qv(q, f.n), Q = qm(qa([0, 1, 0], az - Math.atan2(n[0], n[2])), q), u = qv(Q, f.up), s = u[1] + (side || 1) * .1 * (u[0] * Math.cos(az) - u[2] * Math.sin(az)); if (s > bs) { bs = s; best = Q; } }); return qn(best); };
  /* 现在这个朝向，几号面正对着看的人；second 是第二接近的 */
  /* 平放着、那朵花朝人：az 是人在哪边。五种转法里挑 1 在最上头的那种 */
  const capPose = az => { let best = null, bs = -9; for (const d of FC) { if (Math.abs(dot(d.n, nrm(VX[CAP])) + .188) > .02) continue; const q = turnTo(d.n, [0, -1, 0]), v = qv(q, VX[CAP]), Q = qm(qa([0, 1, 0], az - Math.atan2(v[0], v[2])), q), u = qv(Q, NUMF[1].n), sc = u[1] - .02 * (u[0] * Math.cos(az) - u[2] * Math.sin(az)); if (sc > bs) { bs = sc; best = Q; } } return qn(best); };
  { const q = capPose(0); for (let i = 1; i < 6; i++) { const f = NUMF[i]; f.up = f.v.map(z => nrm([0, 1, 2].map(j => VX[z][j] - f.n[j] * INR))).sort((a, b) => qv(q, b)[1] - qv(q, a)[1])[0]; } }
  const facing = (q, eye) => { const e = qv(qi(q), eye); let a = -9, b = -9, ia = 0, ib = 0; for (const f of FC) { const d = dot(f.n, e); if (d > a) { b = a; ib = ia; a = d; ia = f.num; } else if (d > b) { b = d; ib = f.num; } } return [ia, ib, a, b]; };
  const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

  /* ==== 骰子的物理：和小程序 run-die/engine/sim.js 里这一段一字不差 ==== */
  /* 正二十面体刚体。一格 1/240 秒；空中是精确的抛物线和不变的角速度，碰到的那一刻精确找出来，不会陷进地里。
     碰撞：几个角一起解，法向只推不拉，摩擦不超过 mu 倍，弹性只看撞得多快；还有很小的滚动阻力和立着转的阻力，都和压在地上的力成正比，所以是连续的。
     每一格算完核一次总能量（动 + 转 + 高度），多出来的一律扣掉。这里没有任何随机。
     坐标以镜头站的地方为原点：x 向右，y 向上，z 朝自己。网页 die.js 和小程序 sim.js 里这一段一字不差。 */
  const FAST = 7, HZ = 240, H1 = 1 / HZ, REC = 2, VW = new Float64Array(36), GP = new Float64Array(12), CP = new Int8Array(48), CI = new Int8Array(48), CT = new Float64Array(48), LN = new Float64Array(48), LX = new Float64Array(48), LZ = new Float64Array(48);
  /* o: {p, v, w, q, R, g, e0 e1 弹性, mu 摩擦, kr 滚动阻力, ks 立着转的阻力, walls:[[nx, nz, d]], on?} */
  function body0(o) { const PL = [[0, 1, 0, 0]].concat(o.walls.map(w => [w[0], 0, w[1], w[2]])); return {o, PL, on: PL.map(p => p[0] * o.p[0] + p[1] * o.p[1] + p[2] * o.p[2] >= p[3] + o.R), x: Float64Array.of(...o.p, ...o.v, ...o.w, ...o.q), s: 0, k: 0, calm: 0, hit: [], top: [], over: false, loss: 0, buf: null}; }
  const energy = (x, o) => (x[3] * x[3] + x[4] * x[4] + x[5] * x[5] + (x[6] * x[6] + x[7] * x[7] + x[8] * x[8]) * .2894 * o.R * o.R) / 2 + o.g * x[1];
  function spinBy(x, t) { const wx = x[6], wy = x[7], wz = x[8], m = Math.sqrt(wx * wx + wy * wy + wz * wz); if (m < 1e-9) return; const s = Math.sin(m * t / 2) / m, a = wx * s, b = wy * s, c = wz * s, d = Math.cos(m * t / 2), X = x[9], Y = x[10], Z = x[11], W = x[12]; let q0 = d * X + a * W + b * Z - c * Y, q1 = d * Y - a * Z + b * W + c * X, q2 = d * Z + a * Y - b * X + c * W, q3 = d * W - a * X - b * Y - c * Z; const l = 1 / Math.sqrt(q0 * q0 + q1 * q1 + q2 * q2 + q3 * q3); x[9] = q0 * l; x[10] = q1 * l; x[11] = q2 * l; x[12] = q3 * l; }
  let QX = 9, QY = 9, QZ = 9, QW = 9, QR = 0;   // 上一次算的是哪个朝向，一样就不重算
  function corners(x, R) { const X = x[9], Y = x[10], Z = x[11], W = x[12]; if (X === QX && Y === QY && Z === QZ && W === QW && R === QR) return; QX = X; QY = Y; QZ = Z; QW = W; QR = R; for (let i = 0; i < 12; i++) { const v = VX[i], a = v[0] * R, b = v[1] * R, d = v[2] * R, tx = 2 * (Y * d - Z * b), ty = 2 * (Z * a - X * d), tz = 2 * (X * b - Y * a); VW[i * 3] = a + W * tx + Y * tz - Z * ty; VW[i * 3 + 1] = b + W * ty + Z * tx - X * tz; VW[i * 3 + 2] = d + W * tz + X * ty - Y * tx; } }
  const depth = (x, L) => { const g = L[0] * x[0] + L[1] * x[1] + L[2] * x[2] - L[3]; if (g > QR + .3) return g - QR; let m = 9; for (let i = 0; i < 12; i++) m = Math.min(m, g + L[0] * VW[i * 3] + L[1] * VW[i * 3 + 1] + L[2] * VW[i * 3 + 2]); return m; };
  const fly = (x, g, t) => { x[0] += x[3] * t; x[1] += x[4] * t - g * t * t / 2; x[2] += x[5] * t; x[4] -= g * t; spinBy(x, t); };
  /* 空中：永远从离地那一刻直接算到现在，一步跨过去和一格一格走，结果一位不差（往后算的那把和真放的那把才会停在同一面） */
  const glide = (S, j) => { if (!S.ai) { S.ax = S.x.slice(); S.ai = 0; } S.ai += j; S.x.set(S.ax); fly(S.x, S.o.g, S.ai * H1); };
  /* 一起解的先后按远近排，不按角的编号：同一个姿态不管哪个角是几号，结果都一样 */
  const order = n => { for (let i = 1; i < n; i++) for (let j = i; j > 0; j--) { const a = CP[j - 1], b = CP[j]; if (a < b || a === b && VW[CI[j - 1] * 3 + 2] <= VW[CI[j] * 3 + 2]) break; CP[j] = a; CP[j - 1] = b; const p = CI[j], u = CT[j]; CI[j] = CI[j - 1]; CI[j - 1] = p; CT[j] = CT[j - 1]; CT[j - 1] = u; } };
  /* 碰着的几个角一起解。t：这一小段多长；hard：真撞上了（不是搁着）。回最大的一下法向冲量 */
  function solve(S, n, t) {
    const o = S.o, x = S.x, I = .2894 * o.R * o.R; order(n); let sum = 0, big = 0; const w0 = Math.sqrt(x[6] * x[6] + x[8] * x[8]);   // 滚得慢，阻力跟着小：不会卡在棱上
    for (let c = 0; c < n; c++) LN[c] = LX[c] = LZ[c] = 0; let RX = 0, RY = 0, RZ = 0;
    for (let it = 0, ch = 1; it < 12 && ch > 1e-6; it++) { ch = 0;   // 不再变了就停
      for (let c = 0; c < n; c++) {
        const L = S.PL[CP[c]], i = CI[c] * 3, nx = L[0], ny = L[1], nz = L[2], rx = VW[i], ry = VW[i + 1], rz = VW[i + 2], cx = ry * nz - rz * ny, cy = rz * nx - rx * nz, cz = rx * ny - ry * nx;
        let ux = x[3] + x[7] * rz - x[8] * ry, uy = x[4] + x[8] * rx - x[6] * rz, uz = x[5] + x[6] * ry - x[7] * rx, un = ux * nx + uy * ny + uz * nz, l = LN[c], d = (CT[c] - un) / (1 + (cx * cx + cy * cy + cz * cz) / I); LN[c] = Math.max(0, l + d); d = LN[c] - l; ch += Math.abs(d);
        x[3] += nx * d; x[4] += ny * d; x[5] += nz * d; x[6] += cx * d / I; x[7] += cy * d / I; x[8] += cz * d / I;
        /* 摩擦：两个切向一起收在圆锥里。边是看不见的，不给摩擦，不会靠在上面站住 */
        ux = x[3] + x[7] * rz - x[8] * ry; uy = x[4] + x[8] * rx - x[6] * rz; uz = x[5] + x[6] * ry - x[7] * rx; un = ux * nx + uy * ny + uz * nz; const ax = ny ? 1 : 0, az = ny ? 0 : -nx, a2 = ny ? 0 : nz, by = ny ? 0 : 1, bz = ny ? 1 : 0;   // 切向 a = (ax 或 nz, 0, az)，b = 竖着（墙）或 z（地）
        const A0 = ny ? 1 : nz, A2 = ny ? 0 : -nx, ua = ux * A0 + uz * A2, ub = uy * by + uz * bz, ex = ry * A2, ey = rz * A0 - rx * A2, ez = -ry * A0, fx = ry * bz - rz * by, fy = -rx * bz, fz = rx * by, ka = 1 + (ex * ex + ey * ey + ez * ez) / I, kb = 1 + (fx * fx + fy * fy + fz * fz) / I;
        let pa = LX[c] - ua / ka, pb = LZ[c] - ub / kb; const m = Math.sqrt(pa * pa + pb * pb), M = ny ? o.mu * LN[c] : 0; if (m > M) { const k = m ? M / m : 0; pa *= k; pb *= k; } const da = pa - LX[c], db = pb - LZ[c]; LX[c] = pa; LZ[c] = pb; ch += Math.abs(da) + Math.abs(db);
        x[3] += A0 * da; x[5] += A2 * da + bz * db; x[4] += by * db; x[6] += (ex * da + fx * db) / I; x[7] += (ey * da + fy * db) / I; x[8] += (ez * da + fz * db) / I;
      }
      sum = 0; for (let c = 0; c < n; c++) if (!CP[c]) sum += LN[c];
      if (sum) { let a = RX - x[6] * I, b = RZ - x[8] * I; const m = Math.sqrt(a * a + b * b), M = o.kr * sum * Math.min(1, w0 / 3); if (m > M) { a *= M / m; b *= M / m; } x[6] += (a - RX) / I; x[8] += (b - RZ) / I; ch += Math.abs(a - RX) + Math.abs(b - RZ); RX = a; RZ = b; const y = Math.max(-o.ks * sum, Math.min(o.ks * sum, RY - x[7] * I)); x[7] += (y - RY) / I; RY = y; }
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
  /* 挑好的出手：从最高点那一刻记起，每条是 朝向×1000 四个、转速×10 三个、横着的速度×10 两个、从那一刻到停往右往前挪多少×10、停下来那一面偏几弧度×100、一路上最左最右到哪×10。
     同一套物理先在电脑上算过：一下比一下低，第二下、第三下都在该有的高度，停得正。七档高度，每档十二条，左右翻过来又是十二条。怎么挑的见「骰子物理的数」 */
  const TOPS = [1.27, 2.1, 2.35, 2.6, 2.9, 3.2, 3.46], BOOK = '418,-400,-713,-395,-8,-32,-84,2,-36,-37,-20,-3,-39,1;339,379,567,-648,-21,44,104,6,-22,32,-1,16,0,35;520,-463,192,691,68,-44,-43,-2,-28,27,-8,4,-1,28;632,226,364,-646,-48,40,74,-4,-30,46,-25,22,-2,49;136,-99,-924,342,-32,-34,87,-7,-42,28,7,6,-3,33;532,78,-708,458,114,41,17,-5,-41,51,-29,13,-2,51;212,-636,318,670,70,66,40,24,-32,-19,-7,-15,-19,8;632,-502,379,452,75,-33,45,-20,-37,-5,2,17,-7,4;-689,-18,625,-366,9,56,-83,31,-24,-6,-37,20,-13,11;-690,386,147,-594,-81,36,30,-8,-24,-5,2,6,-14,0;-51,-680,-379,626,5,-39,-103,-19,-41,22,-14,5,-7,25;-111,-397,-312,856,-43,-73,85,0,-23,11,-25,-5,0,13|-5,392,-466,-793,94,-44,-34,3,-24,-40,-10,4,-45,2;206,-751,-541,-318,-69,76,-66,8,-27,28,-12,8,0,37;165,293,850,405,78,63,25,1,-29,-52,-5,14,-57,1;321,9,-706,632,92,68,40,-6,-19,-38,-28,7,-39,0;-189,909,8,370,102,-58,51,3,-26,48,-9,17,0,49;667,-226,642,303,-58,48,-96,-5,-27,46,-21,-18,-3,47;428,-80,-738,516,-72,-64,2,-12,-37,-2,-19,-14,-6,2;10,-900,-150,409,56,77,81,-4,-40,-11,-21,14,-16,0;519,202,594,-580,-104,-46,54,-2,-34,16,-8,-5,-1,29;52,588,613,525,-90,-79,44,-39,-20,21,-14,-5,-17,22;-270,484,20,832,20,71,-71,-15,-35,22,12,7,-7,23;-670,571,-462,-108,71,63,-5,12,-23,-14,7,-6,-23,5|-658,58,296,-690,102,-34,7,9,-50,50,5,-4,0,51;-58,213,895,-388,83,-68,6,6,-19,-51,-31,-10,-53,3;-618,52,-619,-482,96,-72,-20,-6,-28,-21,-22,5,-24,0;-88,557,-574,-594,43,33,-94,-7,-15,-26,-42,18,-26,3;609,570,539,115,109,47,-38,-7,-26,30,-10,5,-4,30;-7,744,-351,568,-53,-84,-68,1,-36,46,-21,3,0,47;280,-858,-318,-290,-90,45,23,-22,-15,16,1,22,-10,16;277,471,-593,592,7,-44,-104,-20,-17,4,-9,-6,-9,17;715,553,232,-360,72,67,-90,-38,-44,20,8,4,-18,21;-282,621,-403,610,84,41,49,-3,-47,1,5,0,-18,1;165,686,708,30,114,47,-8,-37,-49,23,-4,-4,-17,23;-305,33,910,280,73,65,-50,-36,-31,12,-19,18,-17,15|-225,833,501,69,87,-53,-95,-6,-48,-25,17,-17,-26,0;483,511,-363,612,-7,60,-112,-1,-41,48,13,-2,-1,48;62,326,901,281,-60,93,85,3,-41,48,-6,11,0,52;591,-100,656,459,133,50,-25,-9,-50,-40,21,-9,-40,0;377,-610,-74,-694,113,82,33,-6,-32,56,12,9,-3,57;735,-620,-171,213,-89,-77,77,-3,-25,-30,-32,1,-37,0;-604,-429,472,-478,48,43,-126,-35,-15,12,4,-3,-17,16;549,678,220,437,-103,39,-5,-23,-47,21,0,-15,-12,29;61,-112,944,-304,71,-79,-73,-22,-40,6,-5,16,-22,7;-301,-926,210,86,69,73,-47,-12,-29,16,1,1,-11,20;-116,-301,-945,-47,109,-47,-42,-30,-19,31,6,-21,-15,34;-306,-670,526,424,-77,49,-91,11,-36,1,6,-18,-2,20|-716,-126,-155,-669,-40,46,-95,9,-44,30,6,8,0,40;-375,141,-910,109,61,71,66,8,-42,-59,18,0,-59,4;-540,-514,582,-325,-97,77,-6,-9,-34,-40,-22,-13,-41,0;-339,649,-90,675,-51,72,116,8,-42,-42,-25,-17,-43,4;859,-415,37,-299,102,66,-45,-7,-26,-43,-4,9,-47,0;135,-227,-707,656,82,-43,76,2,-43,-40,10,-18,-44,1;-276,-653,-601,-368,106,49,67,30,-45,-5,-4,0,-8,15;732,93,-663,127,85,63,-46,-7,-43,5,13,8,-10,6;567,-15,824,5,79,-59,56,-6,-38,-1,-13,-3,-3,12;-16,-102,-512,853,110,-54,54,4,-47,3,7,-1,-18,3;723,163,-152,654,81,62,-46,17,-20,4,-3,-19,-4,9;620,-68,-330,-708,-79,67,92,40,-41,-18,-14,-17,-22,20|-751,387,-201,-497,-1,-46,143,5,-21,-54,-7,15,-55,3;-641,435,-345,531,77,60,-67,-7,-28,33,3,-20,-4,35;376,452,-555,-589,44,-70,100,9,-50,19,-4,7,-8,20;698,-512,72,-496,25,-83,-88,5,-48,45,22,-8,0,49;-654,-485,580,12,-36,79,-88,5,-42,-44,-12,-19,-48,3;-660,-400,-338,-538,92,-73,-18,4,-36,-38,-11,7,-39,3;145,-577,-427,681,-109,45,31,-35,-29,12,-32,-12,-19,22;-501,201,-699,470,-13,-66,-112,-34,-34,32,13,-19,-19,32;329,-906,265,-22,-62,52,-105,-38,-22,37,-18,-6,-21,40;693,408,408,-432,125,-79,18,-1,-47,-14,4,5,-15,8;-750,516,401,-105,114,55,55,-10,-50,12,20,1,-6,12;321,-915,-29,-243,7,85,93,34,-20,-15,3,17,-22,19|635,579,360,-364,-82,-48,-74,-6,-47,42,13,21,-4,48;-358,431,-828,-15,37,85,88,2,-49,43,-12,-5,0,52;239,-47,-726,644,126,82,23,-2,-49,44,-11,-11,-2,44;-628,-47,754,-187,104,102,-31,-1,-47,-53,10,-7,-54,0;128,690,-393,595,110,-52,-13,4,-34,-39,0,-12,-43,3;581,-638,-498,-94,4,84,-107,-2,-29,46,0,7,-2,47;-659,327,-474,483,13,74,121,21,-39,-14,-8,18,-19,12;-523,138,275,-795,98,92,84,31,-49,-13,-14,-5,-14,18;-721,207,-270,-604,126,-47,-73,-37,-27,17,-25,22,-21,24;-91,-624,-729,266,51,-70,98,20,-48,-24,-16,-16,-25,11;-438,266,652,-558,99,-45,-73,-34,-33,10,-27,-9,-19,11;630,-489,252,549,-26,-78,-96,3,-34,44,0,-2,0,45'.split('|').map(b => b.split(';').map(e => { const a = e.split(',').map(Number); return {q: qn(a.slice(0, 4).map(v => v / 1000)), w: a.slice(4, 7).map(v => v / 10), v: a.slice(7, 9).map(v => v / 10), d: a.slice(9, 11).map(v => v / 10), e: a[11] / 100, lo: a[12] / 10, hi: a[13] / 10}; }));
  /* 转了以后外形一模一样的六十种转法 */
  const SAME = (() => { const b = qi(frm(FC[0])), o = []; FC.forEach(f => f.v.forEach(i => o.push(qn(qm(frm({n: f.n, up: nrm([0, 1, 2].map(k => VX[i][k] - f.n[k] * INR))}), b))))); return o; })();
  /* 出手：v 手指速度（像素/毫秒），没有就是点一下；x 手里那颗现在的状态；F 场子。力气定抛多高，方向定往哪去；再从表里挑一条顺手的：落点近、手里转过去的角度小 */
  function launch(v, x, R, r, F, again, avoid, used) {   // used：这颗骰子最近用过的几条，先让一让，同样点一下也不会次次一样
    used = used || [];
    const FLY = INR * R, sp = v ? Math.hypot(v[0], v[1]) : 0, tap = sp < .12, pw = tap ? .4 : clamp(sp / 2.6, .08, 1), T = PUSH * H1, g = PLAN.g, want = again ? 1.27 : tap ? 2.6 : Math.max(2.35, 1.85 + 1.61 * pw);
    const mid = F.aim, hw = Math.max(0, F.cam.w / 2 * mid / F.cam.f - R * 1.5), tx = tap ? 0 : clamp(v[0] * 1.6, -hw, hw), most = (F.cap(-x[2] + .8, pw, (x[0] + tx) / 2) - FLY) / 2 / R + .03;
    let b = again ? 0 : 1; if (!again) for (let i = 2; i < 7; i++) if (TOPS[i] <= most && Math.abs(TOPS[i] - want) < Math.abs(TOPS[b] - want)) b = i;
    const top = FLY + TOPS[b] * 2 * R, k = T / 2, c = x[1] + x[4] * T / 2 - top, n = Math.round((-k + Math.sqrt(Math.max(0, k * k - 2 * c / g))) * HZ), t = n * H1, up = g * t, y1 = top - g * t * t / 2, px = x[0] + x[3] * k, pz = x[2] + x[5] * k; let best = null;
    for (const e of BOOK[b]) for (const m of [1, -1]) {
      const w = [e.w[0], e.w[1] * m, e.w[2] * m], V = [e.v[0] * m, up, e.v[1]], X = px + V[0] * (k + t) + e.d[0] * m, Z = pz + V[2] * (k + t) + e.d[1], d = -Z, W = Math.hypot(...w), q1 = qm(qa(w.map(q => q / W), -W * t), [e.q[0], e.q[1] * m, e.q[2] * m, e.q[3]]);
      /* 手推完自己会转到哪；离这一条要的朝向最近的是六十种里哪一种 */
      const z = x.slice(); for (let i = PUSH; i > 0; i--) push(z, V, w, i); const o = [z[9], z[10], z[11], z[12]], a = qm(qi(q1), o); let s = SAME[0], D = 0; for (const p of SAME) { const u = Math.abs(p[0] * a[0] + p[1] * a[1] + p[2] * a[2] + p[3] * a[3]); if (u > D) { D = u; s = p; } }
      const gap = 2 * Math.acos(Math.min(1, D)), half = lateral(F.cam, d) - R * 1.05 - 22 * d / F.cam.f, fall = k + t + Math.sqrt(4 * TOPS[b] * R / g), Xf = px + V[0] * fall, Xa = px + V[0] * (k + t), da = -pz - V[2] * (k + t), far = Math.max(Math.abs(Xa + (m > 0 ? e.hi : -e.lo)), Math.abs(Xa + (m > 0 ? e.lo : -e.hi))), wide = Math.max(0, far - half - (d > da ? (da - d) * .2 : 0)) + Math.max(0, Math.abs(Xf) - (F.cam.w / 2 - 22) * (-pz - V[2] * fall) / F.cam.f + R * 1.05) + Math.max(0, Math.abs(Xa) - (F.cam.w / 2 - 22) * da / F.cam.f + R * 1.05), tall = Math.max(0, top - F.cap(da, pw, Xa) - .1), cost = gap * 1.6 + Math.abs(X - tx) * .22 + Math.abs(d - mid) * .16 + Math.max(0, Math.abs(X) - half) * 14 + (d < F.zone.near || d > F.zone.far ? 4 : 0) + (lapAt({R, cam: F.cam, avoid}, X, d) > 0 ? 6 : 0) + Math.max(0, Math.abs(e.e * m + Math.atan2(X, d)) - .14) * 6 + wide * 14 + tall * 3 + r() * .5 + (used.includes(e.w[0] * m + e.q[1]) ? 1.3 : 0);
      if (!best || cost < best.cost) best = {cost, id: e.w[0] * m + e.q[1], gap, v: V, w, q: qm(q1, s), y: y1, at: [z[0], z[2]], o};
    }
    used.push(best.id); if (used.length > 5) used.shift();
    const f = qm(best.q, qi(best.o)), l = Math.hypot(f[0], f[1], f[2]) || 1, h = f[3] < 0 ? -1 : 1;
    return {power: pw, H: TOPS[b], v: best.v, w: best.w, gap: best.gap, y: y1, q: best.q, ax: [f[0] / l * h, f[1] / l * h, f[2] / l * h], ang: 2 * Math.atan2(l, f[3] * h)};
  }
  /* 从表里挑的那一条：手推的时候顺势把骰子转到位、送到该松手的高度，两头都接得平。n 还剩几格 */
  function serve(x, l, n) { const z = l.z || (l.z = x.slice()); push(z, l.v, l.w, n); const u = 1 - (n - 1) / PUSH, e = u * u * (3 - 2 * u); if (l.dy == null) { const p = z.slice(); for (let i = n - 1; i > 0; i--) push(p, l.v, l.w, i); l.dy = l.y - p[1]; } x.set(z); x[1] = n > 1 ? z[1] + l.dy * e : l.y; x.set(n > 1 ? qn(qm(qa(l.ax, l.ang * e), [z[9], z[10], z[11], z[12]])) : l.q, 9); }
  /* 停在 (x, 离镜头 d) 的那颗，在画面上压进别人多少像素。多留 26：停稳以后镜头还会挪一点，近的比远的挪得多 */
  const lapAt = (o, x, d) => { let m = -1e9; for (const a of o.avoid || []) { const k = o.cam.f / d; m = Math.max(m, a.r + o.R * k + 26 - Math.hypot(x * k - a.x, (o.cam.eye - INR * o.R) * k - a.y)); } return m; };
  const lateral = (cam, d) => cam.w / 2 * d / cam.f;
  /* 光看弹的那几下扣多少分，回 [第二下和越弹越高的, 一共的]。all：已经停了，后面不会再有 */
  const hops = (h, loose, all) => { h = h.filter(y => y > .035); let c = 0, c2 = 0; for (let i = 1; i < h.length; i++) if (h[i] >= h[i - 1]) c += 6 * (1 + h[i] - h[i - 1]); const up = c; if (!loose) for (const [i, a, b, k, m] of [[1, .3, .6, 8, 1.5], [2, .1, .2, 14, 1]]) { if (!all && h.length <= i) break; const y = h[i] || 0, q = Math.max(0, a + .015 - y, y - b + .015) * k + (y < a || y > b ? m : 0); c += q; if (i === 1) c2 = q; } return [c2 + up, c]; };
  /* 出手以前先看第二下：它只由出手定，飞出去就改不了；别的（第三下、歪几度、停哪）飞着还能再挑 */
  const rank = (two, all, tiny) => tiny ? all : two + .55 * (all - two);
  /* 停得好不好：0 分最好。每一下都要比前一下低；第二下、第三下在该有的高度；停在画里、不压别人那颗、有一面差不多正对着人 */
  function judge(S, o, t0) {
    if (!S.over) return null;
    const R = o.R, FLY = INR * R, x = S.x, d = -x[2], h = S.top.map(y => (y - FLY) / 2 / R).filter(y => y > .035), off = (y, a, b) => Math.max(0, a - (y || 0), (y || 0) - b), T = S.s * H1 + (t0 || 0), half = lateral(o.cam, d) - R - 18 * d / o.cam.f, out = Math.max(0, o.zone.near - d, d - o.zone.far) + Math.max(0, Math.abs(x[0]) - half);
    const l = lapAt(o, x[0], d), lap = Math.max(0, l), soft = Math.max(0, l + 20);
    const az = Math.atan2(-x[0], d), q = [x[9], x[10], x[11], x[12]]; eye = [Math.sin(az) * Math.cos(READ), Math.sin(READ), Math.cos(az) * Math.cos(READ)], face = facing(q, eye)[0], nf = qv(q, NUMF[face].n); let e = Math.atan2(nf[0], nf[2]) - az; e = Math.abs(nf[1] - 1 / 3) > .05 ? 1 : Math.atan2(Math.sin(e), Math.cos(e));
    const wall = S.hit.reduce((m, q) => m + (q.c ? 1 : 0), 0);
    const [two, hop] = hops(h, o.loose, true); return {two, score: hop + off(T, 2.05, 2.75) * 4 + (off(T, 2, 2.8) ? 1 : 0) + (out ? 2 + out * 2 : 0) + (lap ? 8 + lap * .1 : soft * .006) + Math.abs(e) * .5 + Math.max(0, Math.abs(e) - .24) * 14 + (o.pen == null ? 0 : Math.max(0, Math.abs(x[0] - o.pen) - .7 * R) * 3) + wall * (o.pen == null ? 1.5 : .1) + Math.abs(d - o.zone.mid) * .12, face, e, h, T, d, out, lap, eye, q};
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
    const plot = (y, k) => { const tw = k === 'twist', q = tw ? twirl(y, R, r, F) : (o.launch || launch)(flicks ? null : o.v, y, R, r, F, flicks, o.avoid, o.used), N = tw ? FLICK : PUSH, b = y.slice(); for (let i = N; i > 0; i--) tw ? tip(b, q, i) : q.q ? serve(b, q, i) : push(b, q.v, q.w, i); q.z = null; return {k, l: q, base: b, n: N, tried: 0, best: null, cur: null, t0: N * H1, loose: o.loose || tw || flicks > 0}; };
    const begin = p => { live = plan = rec = face = next = null; topped = spun = slow = reached = false; j0 = hi = idx = 0; j1 = 1; P = p; l = p.l; left = p.n; mode = p.k; born = at; };
    /* 第 0 把就是原样；别的在松手那一下差一点点。已经飞出去的，只许差千分之四以内 */
    const vary = p => { const y = p.base.slice(), W = Math.hypot(y[6], y[7], y[8]), k = p.tiny ? .005 : p.k === 'twist' ? .05 : .5; if (p.tried || p.tiny) { for (let i = 6; i < 9; i++) y[i] += (r() - .5) * W * k; if (!p.tiny) { y[3] += (r() - .5) * 2.4; y[5] += (r() - .5) * 2.4; } } return y; };
    const seek = (p, ms) => {
      const z = now(), FLY = INR * R; let cap = 128; while (cap-- && p.tried < 600 && (!p.best || p.best.score > GOOD)) {
        if (!p.cur) { const y = vary(p); p.cur = from(spec, y); p.cur.x0 = y; } const c = p.cur; run(c, 20);
        if (p.best && rank(...hops(c.top.map(y => (y - FLY) / 2 / R), p.loose), p.tiny) >= p.best.rank) { p.tried++; p.cur = null; }   // 光这几下就已经不如手上那把，不用往下算
        else if (c.over || c.s > HZ * 6) { p.tried++; const j = judge(c, {...spec, loose: p.loose}, p.t0); const v = j && rank(j.two, j.score, p.tiny); if (j && (!p.best || v < p.best.rank)) p.best = {...j, rank: v, x0: c.x0, s: c.s, fast: c.fast || 0}; p.cur = null; }
        if (now() - z > ms) break;
      }
    };
    const take = b => { const keep = live; plan = b; live = from(spec, b.x0); live.s = at; if (keep) { live.top = keep.top.slice(); } end = at + b.s; plan.fast = at + b.fast; log.score = b.score; rec = null; if (face) label(); };
    /* 编号换一套等价的：物理上停在朝人的那一面，写着的就是 n */
    const label = () => { if (!plan.eye) return; const q = plan.q, f = NUMF[plan.face], up = [0, 1, 2].map(z => qm(qa(f.n, z * Math.PI * 2 / 3), frm(f))).sort((a, b) => qv(qm(q, b), [0, 1, 0])[1] - qv(qm(q, a), [0, 1, 0])[1])[0]; S0 = qm(up, qi(frm(NUMF[n]))); face = n; };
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
    let fore = null;
    const ahead = go => {
      const k = n == null ? 'twist' : 'push'; if (next && next.k === k) { if (!go) seek(next, MS); return; }
      if (!go) { if (!fore || fore.of !== plan) { fore = from(spec, plan.x0); fore.of = plan; } const left = due() + 1 - at0 - fore.s; if (left > 0 && !fore.over) { run(fore, Math.min(60, left)); return; } }   // 往后走到那一刻，分几帧走完
      flicks++; next = plot(go ? x : fore.x.slice(), k); flicks--;
    };
    /* 转得慢下来、眼看要停了：这时候就该拨，不等它停死 */
    const due = () => Math.min(end - 26, Math.max(plan.fast + 50, at0 + 60));
    const judge0 = {score: 99, s: HZ * 3, fast: 0, face: 0};
    const one = () => {   // 走一格
      px.set(x); at++;
      if (mode === 'push' || mode === 'twist') {
        mode === 'twist' ? tip(x, l, left) : l.q ? serve(x, l, left) : push(x, l.v, l.w, left); if (--left) return; for (let i = 0; i < 2000 && !P.best; i++) seek(P, 0);   // 再慢也要算完一把才松手
       
        const b = P.best || {...judge0, x0: P.base.slice()}; at0 = at; log.tried += P.tried; mode = mode === 'twist' ? 'plan' : 'fly'; take(b); x.set(live.x); P = null; return;
      }
      const up = live.x[4]; run(live, 1); x.set(live.x);
      if (!topped && up > 0 && live.x[4] <= 0) { topped = true; beat('top', {}); if (n != null) label(); }
      hits();
      if (mode === 'fly') {
        const y = x[1] - R, u = x[4], T = y > .3 ? (u + Math.sqrt(u * u + 2 * PLAN.g * (y - .2))) / PLAN.g * HZ : 0;   // 离第一次磕地最少还有几格
        if (P && at === P.at) { if (P.best && P.best.score < plan.score - .05 && Math.abs(P.base[0] - x[0]) + Math.abs(P.base[2] - x[2]) < 1e-6) {   // 半路碰过边就不算
          at0 = at; log.nudge = Math.max(log.nudge, Math.hypot(...[6, 7, 8].map(i => P.best.x0[i] - x[i])) / Math.hypot(x[6], x[7], x[8])); take(P.best); x.set(live.x); } log.tried += P.tried; P = null; }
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
  /* ---------- 样子：倒了棱的二十面体，数字刻在面上，光在肚子里 ---------- */
  const CELL = [128, 160], UNIT = 200, SPR = 32, CX = .32, CY = .40, LIFT = -.062, FONT = [f => `700 ${f}px ui-rounded,"SF Pro Rounded",-apple-system,"PingFang SC",sans-serif`, f => `700 ${f}px "CY WenKai","Songti SC",Georgia,serif`, f => `800 ${f}px "DIN Condensed","Arial Narrow",-apple-system,"PingFang SC",sans-serif`, f => `400 ${f}px ui-rounded,"SF Pro Rounded","PingFang SC",sans-serif`], FS = [116, 122, 146, 116];
  /* 一维距离变换（Felzenszwalb），横一遍竖一遍 */
  function edt(g, w, h) { const n = Math.max(w, h), f = new Float64Array(n), d = new Float64Array(n), v = new Int16Array(n), z = new Float64Array(n + 1), run = (o, st, m) => { for (let i = 0; i < m; i++) f[i] = g[o + i * st]; let k = 0; v[0] = 0; z[0] = -1e20; z[1] = 1e20; for (let q = 1; q < m; q++) { let s; do { const r = v[k]; s = (f[q] - f[r] + q * q - r * r) / (2 * q - 2 * r); } while (s <= z[k] && --k > -1); k++; v[k] = q; z[k] = s; z[k + 1] = 1e20; } k = 0; for (let q = 0; q < m; q++) { while (z[k + 1] < q) k++; const r = v[k]; g[o + q * st] = f[r] + (q - r) * (q - r); } }; for (let x = 0; x < w; x++) run(x, w, h); for (let y = 0; y < h; y++) run(y * w, 1, w); }
  let pen = null; const SDF = {};
  /* 把一个数变成一张距离图：里面是正的，外面是负的。放大不糊，还能算刻痕、透光、两个数之间怎么变 */
  function glyph(t, k) { const key = k + '|' + t; if (SDF[key]) return SDF[key]; const [w, h] = CELL; pen = pen || document.createElement('canvas').getContext('2d', {willReadFrequently: true}); const c = pen.canvas, x = pen; c.width = w; c.height = h; x.clearRect(0, 0, w, h); x.fillStyle = x.strokeStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; let f = FS[k] * (t.length > 1 && k === 2 ? .88 : 1); x.font = FONT[k](f); let m = x.measureText(t).width; const max = t.length > 2 ? 108 : 104, sx = Math.min(1, max / m); const by = h / 2 - LIFT * UNIT + f * .36; x.save(); x.translate(w / 2, by); x.scale(sx, 1); x.fillText(t, 0, 0); if (k === 3 || k === 1) { x.lineWidth = k === 1 ? 6 : 3; x.lineJoin = 'round'; x.strokeText(t, 0, 0); } x.restore(); if (t === '6' || t === '9') x.fillRect(w / 2 - 17, by + 9, 34, k === 3 ? 6 : 8);
    const a = x.getImageData(0, 0, w, h).data, I = new Float64Array(w * h), O = new Float64Array(w * h), out = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) { const v = a[i * 4 + 3] / 255; O[i] = v >= 1 ? 0 : v <= 0 ? 1e20 : Math.pow(Math.max(0, .5 - v), 2); I[i] = v <= 0 ? 0 : v >= 1 ? 1e20 : Math.pow(Math.max(0, v - .5), 2); } edt(O, w, h); edt(I, w, h); for (let i = 0; i < w * h; i++) out[i] = clamp(Math.round(127.5 + (Math.sqrt(I[i]) - Math.sqrt(O[i])) / SPR * 127.5), 0, 255); return SDF[key] = out; }
  const ATL = {}; function atlas(T3, k) { if (ATL[k]) return ATL[k]; const [w, h] = CELL, W = w * 5, d = new Uint8Array(W * h * 4 * 4); for (let n = 1; n <= 20; n++) { const s = glyph(String(n), k), ox = (n - 1) % 5 * w, oy = Math.floor((n - 1) / 5) * h; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = ((oy + y) * W + ox + x) * 4; d[i] = d[i + 1] = d[i + 2] = s[y * w + x]; d[i + 3] = 255; } } return ATL[k] = lin(new T3.DataTexture(d, W, h * 4, T3.RGBAFormat), T3); }
  const lin = (t, T3) => { t.minFilter = t.magFilter = T3.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true; return t; };
  /* 面往里收一圈，中间补上棱和角：棱上的法线从这一面过渡到那一面，光走过去才像真的倒了角。e = 离棱的中线有多近 */
  const geo = T3 => { const B = .09, P = [], N = [], F = [], E = [], at = (v, f) => { const m = [0, 1, 2].map(q => f.n[q] * INR); return [0, 1, 2].map(q => m[q] + (v[q] - m[q]) * (1 - B)); }, put = (p, n, f, e) => { P.push(...p); N.push(...n); F.push(f); E.push(e); }, mid = (a, b) => [0, 1, 2].map(q => (a[q] + b[q]) / 2);
    FC.forEach(f => f.v.forEach(i => put(at(VX[i], f), f.n, f.num, 0)));
    for (let i = 0; i < 20; i++) for (let j = i + 1; j < 20; j++) { const a = FC[i], b = FC[j], s = a.v.filter(q => b.v.includes(q)); if (s.length !== 2) continue; const n = nrm(mid(a.n, b.n)), A = s.map(q => at(VX[q], a)), C = s.map(q => at(VX[q], b)), M = s.map((q, z) => { const m = mid(A[z], C[z]), up = dot(VX[q], n) * .22 + dot(m, n) * .78 - dot(m, n); return [0, 1, 2].map(w => m[w] + n[w] * up); }), tri = (p, q, r) => { const c = crs([0, 1, 2].map(w => q[0][w] - p[0][w]), [0, 1, 2].map(w => r[0][w] - p[0][w])), o = dot(c, n) < 0 ? [p, r, q] : [p, q, r]; o.forEach(z => put(z[0], z[1], 0, z[2])); }; [[A, a.n], [C, b.n]].forEach(([K, kn]) => { tri([K[0], kn, 0], [K[1], kn, 0], [M[1], n, 1]); tri([K[0], kn, 0], [M[1], n, 1], [M[0], n, 1]); }); }
    VX.forEach((v, i) => { const fs = FC.filter(f => f.v.includes(i)), n = nrm(v), ed = []; fs.forEach((a, x) => fs.forEach((b, y) => { if (y > x && a.v.filter(q => b.v.includes(q)).length === 2) ed.push([a, b]); })); const c = [0, 1, 2].map(w => v[w] * .965); ed.forEach(([a, b]) => { const en = nrm(mid(a.n, b.n)), A = at(v, a), C = at(v, b), m0 = mid(A, C), up = dot(v, en) * .22 + dot(m0, en) * .78 - dot(m0, en), M = [0, 1, 2].map(w => m0[w] + en[w] * up); [[A, a.n], [C, b.n]].forEach(([K, kn]) => { const q = [[K, kn, 0], [M, en, 1], [c, n, .9]], cr = crs([0, 1, 2].map(w => q[1][0][w] - K[w]), [0, 1, 2].map(w => c[w] - K[w])); (dot(cr, n) < 0 ? [q[0], q[2], q[1]] : q).forEach(z => put(z[0], z[1], 0, z[2])); }); }); });
    const g = new T3.BufferGeometry(), uv = []; for (let i = 0; i < F.length; i++) { const f = NUMF[F[i]]; if (!f) { uv.push(9, 9); continue; } const p = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], r = crs(f.up, f.n); uv.push(dot(p, r), dot(p, f.up)); } [['position', P, 3], ['normal', N, 3], ['uv', uv, 2], ['num', F, 1], ['seam', E, 1]].forEach(([k, a, n]) => g.setAttribute(k, new T3.Float32BufferAttribute(a, n))); return g; };

  const VS = 'uniform mat4 vp;attribute float num,seam;varying vec3 o,n,wn,w;varying vec2 q;varying float f,e;void main(){o=position;n=normal;q=uv;f=num;e=seam;wn=normalize(mat3(modelMatrix)*normal);vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=vp*p;}';
  const FSH = `precision highp float;varying vec3 o,n,wn,w;varying vec2 q;varying float f,e;uniform sampler2D map,oa,ob;uniform float face,mx,hasO,t,dk,kind,heat,lit,sm,fill,front,dimN,gold,lk,cv,au,gild,burn,ash,lw,cool,low,cr;uniform vec3 camAt,eye,fn,base,ink,edge,glow,res,key,lc,gm;
float H(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
float N3(vec3 p){vec3 i=floor(p),u=fract(p);u=u*u*(3.-2.*u);return mix(mix(mix(H(i),H(i+vec3(1,0,0)),u.x),mix(H(i+vec3(0,1,0)),H(i+vec3(1,1,0)),u.x),u.y),mix(mix(H(i+vec3(0,0,1)),H(i+vec3(1,0,1)),u.x),mix(H(i+vec3(0,1,1)),H(i+vec3(1,1,1)),u.x),u.y),u.z);}
float at(vec2 p){vec2 c=vec2(p.x/.64+.5,.5-p.y/.8);if(c.x<.01||c.x>.99||c.y<.01||c.y>.99)return -1.;if(hasO>.5&&abs(f-face)<.5){float a=texture2D(oa,c).r*2.-1.,b=texture2D(ob,c).r*2.-1.;float g=N3(vec3(p*26.,3.))-.5;return mix(a,b,clamp(mx*1.6-.3+g*.6*(1.-abs(mx*2.-1.)),0.,1.))-.55*(1.-abs(mx*2.-1.))*(.35+g);}float i=floor(f-.5),kr=floor((i+.5)/5.);vec2 k=vec2(i-kr*5.,kr);return texture2D(map,(k+c)/vec2(5.,4.)).r*2.-1.;}
vec2 qc(vec2 p){return mix(p,(p+vec2(0.,.062))*1.1-vec2(0.,.092),cr);}
/* 金：随着转动和视线，从暗铜扫到亮白 */
vec3 mtl(vec3 r,vec2 p){float a=.5+.5*sin(r.y*5.+r.x*3.5+p.y*6.+p.x*3.);a=a*a*(3.-2.*a);float sw=pow(max(0.,sin(t*.8-(p.x+p.y)*2.2)),30.);return (a<.5?mix(gm*vec3(.80,.70,.52),gm,a*2.):mix(gm,mix(gm,vec3(1.,.98,.9),.72),a*2.-1.))+sw*.35;}
float st4(vec2 p,float r){p=abs(p)/r;return smoothstep(0.,.22,1.-pow(p.x+.0001,.52)-pow(p.y+.0001,.52));}
void main(){vec3 N=normalize(n),V=normalize(eye-o),W=normalize(wn),L=normalize(key),VW=normalize(camAt-w);float d=max(dot(W,L),0.),hm=.5+.5*W.y,fr=pow(1.-max(dot(W,VW),0.),3.);
float E=clamp(e,0.,1.);float me=(f>.5&&abs(f-face)<.5)?1.:0.;vec3 fc=fn*.795;float rad=length(o-fc),fo=smoothstep(-.35,.95,dot(normalize(o),fn));float go=smoothstep(front,front-.35,rad);
/* 幸运：第几面亮了几分；烧掉时从里面一块块化开，边上还红着 */
float la=(f>.5&&f<5.5)?clamp(lk-f+1.,0.,1.):0.,kp=1.,em=0.;if(burn>.001){float bn=N3(o*6.+3.)*.62+N3(o*17.)*.38,bf=.17+burn*.66;kp=smoothstep(bf,bf+.05,bn);em=exp(-abs(bn-bf-.02)*26.)*smoothstep(1.,.8,burn);}
float bloom=la*(1.-la)*4.,A=max(au*kp,me*lw),gs=max(au*kp*gild,lw);la=max(la*kp,me*lw)*(1.-.35*dimN*(1.-me));vec3 RV=reflect(-VW,W);
vec3 G=mix(mix(glow,gm,gs*.8),res,go);
/* 实心料：什么都不透，体量全靠明暗。料的底色自己定，配色只染一点；配色给的是深字，就用那个浅底，字才看得清 */
float h=heat,lm=dot(base,vec3(.3,.59,.11)),dark=smoothstep(.2,.45,dot(ink,vec3(.3,.59,.11)));vec3 M,cold=vec3(.76,.86,1.);float gls=0.,pw=60.,rim0=0.;
if(kind<.5){M=vec3(.030,.032,.038);W=normalize(W+.05*(vec3(N3(o*3.),N3(o*3.+7.),N3(o*3.+13.))-.5));gls=1.;pw=150.;rim0=.85;}
else if(kind<1.5){vec3 ax=vec3(.577,.577,.577);float sd=smoothstep(.93,.70,abs(dot(normalize(n),ax))),ly=dot(o,ax)*23.,k=abs(fract(ly)-.5)*2.,fb=step(.80,N3(o*vec3(46.,9.,46.)+3.));M=vec3(.190,.170,.143)*mix(1.,(.42+.58*smoothstep(.0,.30,k))*(.93+.14*H(vec3(floor(ly),1.,1.))),sd)*(.94+.12*N3(o*70.))+fb*.018;gls=.04;pw=12.;rim0=.10;}
else if(kind<2.5){vec3 g=o*4.6;W=normalize(W+.55*(vec3(N3(g),N3(g+7.),N3(g+13.))-.5));float ru=smoothstep(.52,.74,N3(o*2.6+4.)*.65+N3(o*11.)*.35),sc=smoothstep(.93,.99,1.-abs(2.*N3(vec3(dot(o,vec3(.8,.3,-.5))*46.,dot(o,vec3(.2,.9,.4))*.8,3.))-1.));M=mix(vec3(.175,.178,.186),vec3(.225,.125,.075),ru*.75)*(.72+.5*N3(o*17.))+sc*.035;gls=.42*(1.-.75*ru);pw=16.;rim0=.30;}
else{float sp=H(floor(o*52.));M=vec3(.092,.102,.122)*(.84+.32*N3(o*5.))+.055*step(.90,sp)-.02*step(sp,.10);gls=.30;pw=42.;rim0=.38;}
M=mix(base*dk*.70*mix(vec3(1.),M/(kind>.5&&kind<1.5?vec3(.190,.170,.143):vec3(max(dot(M,vec3(.333)),.01))),kind>.5&&kind<1.5?.75:.35)*(.86+.24*N3(o*7.)),max(M+(base-vec3(lm))*.42,vec3(.012)),dark);
d=max(dot(W,L),0.);hm=.5+.5*W.y;fr=pow(1.-max(dot(W,VW),0.),3.);vec3 Hh=normalize(L+VW),SR=reflect(-VW,W);
/* 受光面、背光面、地上反上来的一点、贴地那圈压暗 */
float sh=.24+.22*hm+1.15*d+.20*max(-W.y,0.);sh*=mix(.50,1.,smoothstep(0.,.55,w.y/low));vec3 C=M*sh;
C+=gls*(1.-.85*me*lit)*(pow(max(dot(W,Hh),0.),pw)*.75*vec3(1.,.985,.96)+cold*(smoothstep(.30,.62,SR.y)*smoothstep(1.,.70,SR.y)*.085+smoothstep(.86,.90,dot(SR,normalize(vec3(-.62,.62,.48))))*.22)*(kind<.5?1.:.25));
C+=cold*fr*rim0*(.10+.34*(.5+.5*W.x)+.12*hm)*(1.-.7*me*lit);
{float bv=smoothstep(.12,.85,E),fa=clamp(.5+.5*dot(W,normalize(L+VW*.35)),0.,1.);vec3 ec=edge*.85+.22*dot(edge,vec3(.33));C+=ec*bv*(.085+.30*fa*fa)*(kind>.5&&kind<1.5?.72:1.);}
/* 棱上的金：每套一种长法 */
float nk=0.;if(gs>.002){float gd=smoothstep(.05,.55,E);vec3 mz=mtl(RV,o.xy*1.5+o.z);if(kind<.5)C=mix(C,mz*.95,gs*gd*.9);else if(kind<1.5){float lf=smoothstep(.26,.44,N3(o*9.)*.75+N3(o*24.)*.25);C=mix(C,mz*(.84+.22*N3(o*30.)),gs*smoothstep(.0,.3,E)*lf);nk=smoothstep(.70,.76,N3(o*9.+2.)*.7+N3(o*33.)*.3);}
else if(kind<2.5){vec3 p=o*3.1;p+=.35*(N3(p*1.7)-.5);float v=smoothstep(.93,.985,1.-abs(2.*N3(p)-1.)),fl=.65+.5*N3(o*3.+vec3(0.,-t*.5,0.));C=mix(C,mix(gm,vec3(1.,.95,.7),.5*fl)*fl*1.1,gs*smoothstep(.35,.8,E+.35*(N3(o*13.)-.5)));nk=v;}
else{float pu=pow(.5+.5*sin(dot(o,vec3(5.,8.,3.))-t*3.),8.);C=mix(C,gm*(.75+.9*pu)+pu*.25,gs*smoothstep(.35,.75,E));}}
if(gs>.002&&kind<.5){vec3 g=o*13.,kk=floor(g),j=fract(g)-.5;float v=H(kk+11.);if(v>.80)nk=exp(-dot(j,j)*26.)*pow(.5+.5*sin(t*2.6+v*160.+dot(RV,vec3(9.))),4.)*1.6;}
/* 刻在面上的数 */
if(f<.5)C+=vec3(1.,.42,.10)*em*au*.8;if(f>.5){float s=at(mix(q,qc(q),me*lit)),aa=max(fwidth(s),.004)*.75,inn=smoothstep(-aa,aa,s-.0);vec2 k=vec2(-.007,.007);float bev=clamp((at(q+k)-at(q-k))*2.6,-1.,1.);float rim=smoothstep(.22,.0,abs(s));vec3 nc=mix(C*.30,ink*(.30+.55*sh)*(1.-.45*clamp(sm,0.,1.)*(1.-me)),mix(.62,.92,dark));nc=mix(nc,vec3(dot(nc,vec3(.3,.59,.11)))*vec3(.97,1.,1.06),cool*kp*(1.-lit*me));
vec3 ll=lc*(.72+.36*hm)*(1.+.35*h),mg=mtl(RV,q);if(kind>.5&&kind<1.5)mg*=.92+.20*N3(vec3(q*30.,2.));else if(kind>1.5&&kind<2.5){float fl=N3(vec3(q*9.-vec2(0.,t*.35),1.));mg=mix(gm*vec3(.95,.72,.5),mix(gm,vec3(1.,.96,.78),.75),smoothstep(.15,.8,fl))*1.05;}else if(kind>2.5)mg=mix(gm,vec3(1.,.97,.8),smoothstep(.05,.28,s)*.7)*1.04;vec3 lin=mix(ll,mg,A);float LN=0.,cw=max(cv,me*lw*1.1);
if(gs>.002)C=mix(C,mg,nk*gs*(1.-la)*smoothstep(-.12,-.42,s)*(kind<.5?1.:.8)*(1.-.8*lit));
if(la>.001){vec3 pl=mix(base*.42,vec3(.062,.052,.05),smoothstep(.10,.32,lm));C=mix(C,pl*sh+gm*(.018+.05*A)+C*.10*h,la*.94);
/* 刻线：从三个角往中间走，几颗幸运走多远；满了才合上 */
float e1=-q.y,e2=.866*q.x+.5*q.y,e3=-.866*q.x+.5*q.y,ed=max(e1,max(e2,e3)),al=ed==e1?abs(q.x):ed==e2?abs(.866*q.y-.5*q.x):abs(.866*q.y+.5*q.x),tc=al/.45,co=smoothstep(1.-cw-.05,1.-cw,tc),wd=.009,ap=max(fwidth(ed),.003),ln=0.;vec2 c1=q-vec2(0.,.41),c2=q-vec2(-.355,-.205),c3=q-vec2(.355,-.205);
if(kind<.5){ln=smoothstep(.006+ap,.006,abs(ed-.258))*co*.8;float r=.05+.075*min(cw,1.)*(.9+.1*sin(t*2.));ln=max(ln,max(st4(c1,r*1.25),max(st4(c2,r),st4(c3,r))));}
else if(kind<1.5){float rg=(N3(vec3(q*34.,4.))-.5)*.022;ln=smoothstep(ap*1.6,0.,abs(ed-.251+rg)-.017)*co*smoothstep(.07,.17,N3(vec3(q*20.,9.)));}
else if(kind<2.5){float rg=(N3(vec3(q*8.,f))-.5)*.05+(N3(vec3(q*30.,f))-.5)*.014;ln=smoothstep(ap*1.4,0.,abs(ed-.246+rg*.8)-.007-.006*A)*co;float v=smoothstep(.90,.98,1.-abs(2.*N3(vec3(q*6.5,f*3.))-1.))*smoothstep(-.10,-.3,s);ln=max(ln,v*smoothstep(.75-cw*.5,1.05-cw*.5,tc));}
else{ln=smoothstep(ap*1.3,0.,abs(ed-.252)-.006)*co;float pd=min(length(c1),min(length(c2),length(c3)));ln=max(ln,smoothstep(ap*1.3,0.,abs(pd-.026)-.008));ln=max(ln,smoothstep(ap,0.,abs(ed-.222)-.004)*smoothstep(1.-cw*.62,1.-cw*.62+.03,tc)*step(tc,.80));ln*=.8+.7*pow(.5+.5*sin(tc*7.+t*3.4+f),6.)*max(A,.25);}
LN=clamp(ln,0.,1.)*la*(1.-inn);C=mix(C,lin*(1.+.25*A),clamp(ln,0.,1.)*la*(1.-inn));C+=lin*exp(-clamp(-s,0.,1.)*6.)*(.05+.11*cv+.12*A)*la*(1.-inn);nc=mix(nc,lin,la);nc+=lc*bloom*.8;C+=lc*bloom*.25;}
C+=vec3(1.,.42,.10)*em*step(.002,max(clamp(lk-f+1.,0.,1.)*step(f,5.5),au*.5))*1.1;
float con=abs(lm-dot(ink,vec3(.3,.59,.11)));
C*=1.-(.34*smoothstep(-.16,.0,s)*(1.-inn))*(con<.35?1.:.45);if(kind>.5&&kind<1.5)rim*=1.-smoothstep(.06,.34,h);else C*=1.-.62*h*(1.-lit)*(1.-inn)*smoothstep(-.62,-.04,s)*step(.35,dot(ink,vec3(.33)));C=mix(C,mix(nc,nc*.8,clamp(dimN*(1.-me),0.,1.)),inn);C+=rim*bev*.20*(1.-.7*lit*me);
if(me>.5&&lit>.001){float hot=smoothstep(-.02,.34,s);float gr=kind<.5?.84+.32*N3(vec3(q*34.,t*.8)):kind<1.5?.86+.22*N3(vec3(q*vec2(60.,16.),1.)):kind<2.5?.74+.5*N3(vec3(q*20.,t*1.1)):1.;vec3 core=mix(mix(G,mg*1.15,lw*.55),vec3(1.),(kind>2.5?.86:.66)*hot*(1.-.30*go)*(1.-.35*gold))*(1.08+.12*gold)*gr;float o1=clamp(-s,0.,1.),bl=exp(-o1*7.)*.50+exp(-o1*2.4)*.13;C=mix(C,C*mix(.42,.24,lm),lit*(1.-inn));core/=mix(1.,max(1.,max(core.r,core.g)),gold);C=mix(C,core,inn*lit);C+=G*bl*(1.-inn)*lit*(.8+.2*gr);C=mix(C,min(mg*1.12,vec3(1.)),LN*lw*lit);}
if(me>.5){float r2=dot(q-vec2(0.,LFT),q-vec2(0.,LFT));C+=G*fill*(exp(-r2*8.)*.08+.02);}}
/* 缝：光先从棱里漏出来，靠近那一面的最亮 */
float se=pow(E,kind>2.5?2.4:1.5)*sm*(.16+.84*fo);C+=mix(G,vec3(1.),kind>2.5?.55*smoothstep(.7,1.,E):.18*E)*se*(kind>2.5?1.05:.62);
C=mix(C,vec3(dot(C,vec3(.3,.59,.11)))*.62,ash);
gl_FragColor=vec4(C,1.);}`.replace(/LFT/g, LIFT.toFixed(3));
  /* 地上：一点影子，一点从骰子肚子里漏出来的光。离地越高越散 */
  const GV = 'uniform mat4 vp;varying vec2 p;void main(){p=position.xz;gl_Position=vp*modelMatrix*vec4(position,1.);}', GF = 'precision highp float;varying vec2 p;uniform float k,y,so,lt;uniform vec3 c,s;uniform vec4 sv;uniform vec2 sw;void main(){float r=length(p);if(r>6.)discard;float sh=max(so*(exp(-r*r/.62)*.75+exp(-r*r/1.5)*.35),min(1.,so*1.45)*exp(-pow(r/.80,5.)))*sw.y;sh=max(sh,min(.9,so*1.45)*sv.w*(1.-smoothstep(1.-sw.x,1.+sw.x,length(p-sv.xy)/(.86*sv.z)))*smoothstep(6.,4.6,r));float z=.75+y,l=z/pow(z*z+r*r,1.5)*.66*smoothstep(4.,1.6,r)*(.25+.75*smoothstep(.45,1.15,r))*k;gl_FragColor=vec4(s*sh+c*l,clamp(sh+l*lt,0.,1.));}';
  /* ---------- 一颗骰子的身子：网格、地上的影子和光、几盏灯各自往目标走 ---------- */
  let GEO3 = null; const ease = t => t * t * (3 - 2 * t), RAD = 2.05, FLATY = R => INR * R;
  const camAt = X => [X.ct[0], 9.6, X.ct[1]], yq = X => [0, Math.sin(X.yaw() / 2), 0, Math.cos(X.yaw() / 2)];
  /* 世界 ↔ 站的地方：x 向右、z 朝自己 */
  const toL = (X, p) => { const a = X.yaw(), c = Math.cos(a), s = Math.sin(a), x = p[0] - X.ct[0], z = p[2] - X.ct[1]; return [x * c - z * s, p[1], x * s + z * c]; }, toW = (X, p) => { const a = X.yaw(), c = Math.cos(a), s = Math.sin(a); return [X.ct[0] + p[0] * c + p[2] * s, p[1], X.ct[1] - p[0] * s + p[2] * c]; };
  /* 手里那颗自己的镜头：正对着它，退到 PULL 倍远、视角跟着收窄，所以中心还在原处、一样大，只是不再上小下大。m 是场景那套（投影 × 镜头），p 骰子中心，e 眼睛，u 用几成；
     两套都按「中心那一点的 w 是 1」对齐再混，中间每一刻中心都不动。和小程序 run-die/engine/view.js 的 level 同一条 */
  const PULL = 4;
  function level(m, p, e, u, X) {
    const at = j => m[j] * p[0] + m[4 + j] * p[1] + m[8 + j] * p[2] + m[12 + j], D = at(3), v = [0, 1, 2].map(i => e[i] - p[i]), L = Math.hypot(...v), c = v.map(q => q / L), n = Math.hypot(c[0], c[2]), a = [c[2] / n, 0, -c[0] / n], b = [c[1] * a[2], c[2] * a[0] - c[0] * a[2], -c[1] * a[0]];
    const x0 = at(0) / D, y0 = at(1) / D, d = m[2] * e[0] + m[6] * e[1] + m[10] * e[2] + m[14], k = (at(2) - d) / D, kx = 2 * X.f() / D / X.W(), ky = 2 * X.f() / D / X.H(), dt = q => dot(q, p);
    for (let i = 0; i < 4; i++) { const w = i < 3 ? -c[i] / (PULL * L) : 1 + dt(c) / (PULL * L), x = i < 3 ? a[i] : -dt(a), y = i < 3 ? b[i] : -dt(b), t = [x0 * w + kx * x, y0 * w + ky * y, k * w + (i < 3 ? 0 : d / D), w]; for (let j = 0; j < 4; j++) m[i * 4 + j] = m[i * 4 + j] / D * (1 - u) + t[j] * u; }
  }
  /* 手里那颗：占屏宽 HAND 成；本来就没这么大的小屏不放大。WIDE：正着看，骰子有几个半径宽。扔出去 OUT 秒里换成场景的镜头和大小，回到手里 IN 秒换回来 */
  const HAND = .33, WIDE = 1.9, OUT = .7, IN = .45;
  function body(X, R, n) {
    const T = X.T3, k = DSKIN.look(), v3 = c => new T.Color(c), num = String(n), big = +n > 20 || !NUMF[+n], fnum = big ? 20 : +n, tx = t => { const [w, h] = CELL, s = glyph(t, k.kind), d = new Uint8Array(w * h * 4); for (let i = 0; i < w * h; i++) { d[i * 4] = s[i]; d[i * 4 + 3] = 255; } return lin(new T.DataTexture(d, w, h, T.RGBAFormat), T); };
    const VP = {value: new T.Matrix4()}, U = {vp: VP, low: {value: R}, camAt: {value: X.V(0, 0, 0)}, map: {value: atlas(T, k.kind)}, oa: {value: null}, ob: {value: null}, face: {value: fnum}, mx: {value: 0}, hasO: {value: 0}, t: {value: Math.random() * 40}, kind: {value: k.kind}, dk: {value: k.dk}, heat: {value: 0}, lit: {value: 0}, rn: {value: 0}, ro: {value: 0}, rf: {value: 0}, sm: {value: 0}, fill: {value: 0}, front: {value: -.4}, dimN: {value: .85}, own: {value: 0}, gold: {value: 0}, lp: {value: X.V(0, 0, 0)}, eye: {value: X.V(0, 0, 9)}, fn: {value: X.V(...NUMF[fnum].n)}, base: {value: v3(k.base)}, ink: {value: v3(k.ink)}, edge: {value: v3(k.edge)}, glow: {value: v3(k.glow)}, res: {value: v3(k.glow)}, key: {value: X.V(-.5, .72, .5)}, lk: {value: 0}, cv: {value: 0}, au: {value: 0}, gild: {value: 1}, burn: {value: 0}, ash: {value: 0}, lw: {value: 0}, cool: {value: 0}, cr: {value: 0}, sw: {value: 0}, lc: {value: v3(k.luck[0])}, gm: {value: v3(k.gold)}};
    /* 幸运几颗：颜色一颗比一颗暖，刻线一颗比一颗长；原来就偏黄的数字让一让，把暖色留给幸运 */
    const LC = k.luck.map(v3), ik = v3(k.ink), warm = clamp((ik.r - ik.b) * 1.6, 0, 1) * .85, CV = [0, .22, .42, .62, .82, 1.1]; let lg = null; const lset = v => { const i = Math.floor(v), u = v - i; U.lk.value = v; U.cv.value = CV[i] + ((CV[i + 1] || CV[i]) - CV[i]) * u; U.au.value = ease(clamp((v - 4.25) / .75, 0, 1)); U.cool.value = clamp(v, 0, 1) * warm; const a = LC[clamp(i - 1, 0, 4)], b = LC[clamp(i, 0, 4)]; U.lc.value.copy(a).lerp(b, i ? u : 0); };
    const m = new T.Mesh(GEO3 || (GEO3 = geo(T)), new T.ShaderMaterial({uniforms: U, vertexShader: VS, fragmentShader: FSH, transparent: true, blending: T.NoBlending, depthWrite: true, extensions: {derivatives: true}})); m.geometry = m.geometry.clone(); m.scale.setScalar(R); m.frustumCulled = false;
    const GD = THUD.dirOf(ph().dataset.look || 'stardust'), GU = {sv: {value: new T.Vector4(0, 0, 1, 1)}, sw: {value: new T.Vector2(.14, 1)}, vp: VP, k: {value: 0}, y: {value: 0}, so: {value: X.G.t === 3 ? 0 : X.G.t === 1 ? .8 : .62}, lt: {value: X.G.t === 0 ? .55 : 0}, c: {value: v3(k.glow)}, s: {value: v3(X.G.sh)}}, gr = new T.Mesh(new T.PlaneGeometry(12, 12).rotateX(-Math.PI / 2), new T.ShaderMaterial({uniforms: GU, vertexShader: GV, fragmentShader: GF, transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor})); gr.renderOrder = -2; gr.frustumCulled = false;
    /* 灯：每一盏有目标值和快慢。want 改目标，它自己走过去 */
    const L = {heat: [0, 6], lit: [0, 9], rn: [0, 9], ro: [0, 9], sm: [0, 9], fill: [0, 4], dimN: [.85, 5], gold: [0, 5], gild: [1, 5], ash: [0, 16], lw: [0, 9], cr: [0, 30]}, seq = []; let kick = 0, frn = null, morph = null, txt = null, cur = fnum; const tmp = X.V(0, 0, 0), inv = new T.Quaternion();
    /* 那盏灯：吊在肚子里的一个重东西，骰子一停一转它才跟上来。home 是它想待的地方 */
    const lamp = {o: X.V(0, 0, 0), v: X.V(0, 0, 0), h: X.V(0, 0, 0), p: null, pv: X.V(0, 0, 0), q: null}, tv = X.V(0, 0, 0); const swing = dt => { const p = m.position; if (!lamp.p) { lamp.p = p.clone(); lamp.q = m.quaternion.clone(); } const N = Math.max(1, Math.ceil(dt / .008)), s = dt / N; tv.copy(p).sub(lamp.p).divideScalar(Math.max(.004, dt)); const jump = tv.length() > 160, ax = jump ? 0 : (tv.x - lamp.pv.x), ay = jump ? 0 : (tv.y - lamp.pv.y), az = jump ? 0 : (tv.z - lamp.pv.z); lamp.pv.copy(jump ? tv.set(0, 0, 0) : tv); lamp.p.copy(p); const turnBy = 2 * Math.acos(Math.min(1, Math.abs(lamp.q.dot(m.quaternion)))) / Math.max(.004, dt); lamp.q.copy(m.quaternion);
      lamp.v.x -= ax * .09; lamp.v.y -= ay * .075; lamp.v.z -= az * .09; const on = L.lit[0]; if (on) lamp.h.set(...NUMF[cur].n).applyQuaternion(m.quaternion).multiplyScalar(.34); else { const e = Math.min(.42, turnBy * .028), a = U.t.value * 7.3; lamp.h.set(Math.cos(a) * e, -.10 - e * .3, Math.sin(a * 1.31) * e); }
      const K = on ? 130 : 95, C = on ? 13 : 6.5; for (let i = 0; i < N; i++) { lamp.v.x += ((lamp.h.x - lamp.o.x) * K - lamp.v.x * C) * s; lamp.v.y += ((lamp.h.y - lamp.o.y) * K - lamp.v.y * C) * s; lamp.v.z += ((lamp.h.z - lamp.o.z) * K - lamp.v.z * C) * s; lamp.o.addScaledVector(lamp.v, s); } const l = lamp.o.length(); if (l > .66) { lamp.o.multiplyScalar(.66 / l); lamp.v.multiplyScalar(.6); } };
    const want = (a, v, r) => { L[a][0] = v; if (r) L[a][1] = r; }, at = (ms, f) => seq.push([ms / 1000, f]);
    /* 只管画：m 的位置和大小照旧归滚和碰，画之前才换成手里那套。near 用几成，small() 是手里那套画多大；贴着地时底下不动，拎起来就回到手指那儿 */
    const sized = () => 1 - (1 - B.small()) * B.near, sink = () => FLATY(m.scale.x) * (1 - sized()) * (1 - ease(clamp((m.position.y - FLATY(m.scale.x)) / 2, 0, 1)));
    const see = cam => { const p = B.mid, e = cam.position; VP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); if (B.near) level(VP.value.elements, p, [e.x, e.y, e.z], B.near, X); };
    m.onBeforeRender = (r, s, cam) => { see(cam); const p = B.mid, k = 1 + (PULL - 1) * B.near, e = cam.position, v = m.matrixWorld.elements, z = sized(); for (let i = 0; i < 12; i++) if (i % 4 < 3) v[i] *= z; v[13] = p[1]; U.camAt.value.set(p[0] + (e.x - p[0]) * k, p[1] + (e.y - p[1]) * k, p[2] + (e.z - p[2]) * k); };
    gr.onBeforeRender = (r, s, cam) => see(cam);
    const B = {m, gr, U, k, R, want, near: 0, small: () => 1, get size() { return sized(); }, get lift() { return Math.max(0, m.position.y - FLATY(R)) / (2 * R); }, get mid() { return [m.position.x, m.position.y - sink(), m.position.z]; }, get num() { return cur; }, light1: GU, slosh(x, y) { lamp.v.x += x; lamp.v.y += y; },
      face(num2) { cur = num2; U.face.value = num2; U.fn.value.set(...NUMF[num2].n); },
      tex(a) { [U.oa, U.ob].forEach(q => q.value && q.value.dispose()); if (a == null) { U.hasO.value = 0; U.oa.value = U.ob.value = null; txt = null; return; } txt = a; U.oa.value = tx(a); U.ob.value = tx(a); U.mx.value = 0; U.hasO.value = 1; },
      burn(a, b) { L.rn[0] = U.rn.value = a; L.ro[0] = U.ro.value = b; },
      lit(a) { L.lit[0] = U.lit.value = a; },
      kick(v) { kick = Math.min(1, Math.max(kick, v)); },
      clear() { seq.length = 0; }, at,
      /* 幸运变成 n 颗；burn 是一次烧光。变完才算数 */
      get luck() { return lg ? lg.to : U.lk.value; },
      setLuck(n2, q) { n2 = clamp(Math.round(+n2 || 0), 0, 5); q = q || {}; if (lg) { const p = lg; lg = null; U.burn.value = 0; lset(p.to); p.res(); } const a = U.lk.value; if (a === n2) return Promise.resolve(n2); if (q.ms === 0 || X.still()) { lset(n2); return Promise.resolve(n2); } return new Promise(res => { lg = {a, to: n2, t: 0, burn: q.burn && n2 < a, d: Math.max(.08, (q.ms || (q.burn ? 700 : 260 + 130 * Math.abs(n2 - a))) / 1000), res: () => res(n2)}; if (lg.burn) kick = 1; }); },
      /* 数字换一个：旧的边沿先烧化，再长成新的 */
      morph(a, ms) { a = String(a); return new Promise(res => { const from = txt == null ? String(cur) : txt; if (a === from) return res(); const o = [U.oa.value, U.ob.value]; U.oa.value = tx(from); U.ob.value = tx(a); U.hasO.value = 1; U.mx.value = 0; o.forEach(q => q && q.dispose()); txt = a; morph && morph.res(); morph = {t: 0, d: Math.max(.05, (ms || 240) / 1000), res}; kick = Math.max(kick, .7); }); },
      /* 换成输赢的颜色：从数字往外漫 */
      tint(c, ms) { if (!c) { U.glow.value.set(k.glow); U.res.value.copy(U.glow.value); U.front.value = -.4; frn = null; return; } if (U.front.value > 1.9) U.glow.value.copy(U.res.value); U.res.value.set(c); U.front.value = -.1; frn = 2.6 / ((ms || 620) / 1000); },
      tick(dt) { U.t.value += dt; if (U.sw.value) U.sw.value = Math.min(1, U.sw.value + dt * 1.9); for (let i = 0; i < seq.length; i++) if ((seq[i][0] -= dt) <= 0) { const f = seq[i][1]; seq.splice(i--, 1); f(); } kick *= Math.exp(-dt * 5.5); for (const a in L) { const q = L[a]; U[a].value += (q[0] + (a === 'heat' ? kick * .55 : a === 'sm' ? kick * .35 : a === 'fill' ? kick * .5 : 0) - U[a].value) * (1 - Math.exp(-dt * q[1])); }
        if (lg) { lg.t += dt / lg.d; const u = clamp(lg.t, 0, 1); if (lg.burn) U.burn.value = u; else lset(lg.a + (lg.to - lg.a) * u); if (u >= 1) { const q = lg; lg = null; U.burn.value = 0; lset(q.to); q.res(); } }
        if (morph) { morph.t += dt / morph.d; U.mx.value = ease(clamp(morph.t, 0, 1)); if (morph.t >= 1) { const q = morph; morph = null; q.res(); } } if (frn) { U.front.value += dt * frn; if (U.front.value > 2.5) frn = null; }
        const p = m.position, q = B.mid, c = camAt(X).map((v, i) => q[i] + (v - q[i]) * (1 + (PULL - 1) * B.near)), s = m.scale.x * sized(); inv.copy(m.quaternion).conjugate(); tmp.set(c[0] - q[0], c[1] - q[1], c[2] - q[2]).applyQuaternion(inv).divideScalar(Math.max(.01, s)); U.eye.value.copy(tmp); swing(dt); U.lp.value.copy(lamp.o).applyQuaternion(inv); U.low.value = s; const a = X.yaw(); U.key.value.set(-.5 * Math.cos(a) + .5 * Math.sin(a), .72, .5 * Math.sin(a) + .5 * Math.cos(a)).normalize();
        gr.visible = m.visible; gr.position.set(p.x, .06, p.z); gr.scale.setScalar(Math.max(.01, s)); GU.y.value = Math.max(0, p.y - FLATY(m.scale.x)) / Math.max(.01, s); { const S = THUD.N.shade(GU.y.value / 2); GU.sv.value.set(GD[0] * S.off, GD[1] * S.off, S.size, S.ink); GU.sw.value.set(S.soft, S.core); } GU.k.value = clamp(U.heat.value * .12 + U.lit.value * .32 + U.sm.value * .2 + U.fill.value * .25, 0, 1.3); GU.c.value.copy(U.glow.value).lerp(U.gm.value, U.au.value * U.gild.value * (1 - U.burn.value) * .8).lerp(U.res.value, clamp(U.front.value - .5, 0, 1)); },
      put(p, q) { const w = toW(X, p), y = qm(yq(X), q); m.position.set(...w); m.quaternion.set(...y); },
      at2() { const p = B.mid, c = X.proj(...p), e = camAt(X); return {x: c.x, y: c.y, r: m.scale.x * sized() * X.f() / Math.hypot(p[0] - e[0], p[1] - e[1], p[2] - e[2])}; },
      light(on, quick) { B.clear(); want('ash', 0, 16); want('ro', 0, 30); if (on && !quick) at(120, () => want('rn', 0, 12)); else want('rn', 0, 30); if (!on) { want('cr', 0, 9); want('lw', 0, 7); want('gild', 1, 5); } if (!on) { want('sm', 0, 7); want('lit', 0, 7); want('fill', 0, 6); want('dimN', .85, 5); want('heat', .0, 4); return; } if (quick) { want('sm', .55, 30); want('lit', 1, 30); want('fill', .7, 30); want('dimN', .8, 30); want('heat', .3, 30); return; } want('heat', .22, 5); want('sm', 1, 8); want('dimN', .85, 5); at(50, () => want('lit', 1, 11)); at(430, () => want('fill', .8, 5)); at(620, () => { want('sm', .55, 3); want('heat', .34, 3); }); },
      free() { B.clear(); B.tex(null); m.geometry.dispose(); m.material.dispose(); gr.geometry.dispose(); gr.material.dispose(); }};
    if (big) B.tex(num); return B;
  }
  /* 场子：aim 想停多远，zone 能停在多远到多远，cap(d) 在 d 那么远时中心最高能到哪（不压顶栏）。四条看不见的边都在能停的地方外面，撞上会弹回来 */
  const pullBack = pw => 4 + 7 * pw;   // 出手时镜头往后让这么多，越用力让得越多，抛得再高也在画里。顶栏两头是按钮、中间是空的：走正中的可以高到 60 像素，偏了就收到 92 以下
  function field(X, o) { o = o || {}; const f = X.f(), W = X.W(), hz = X.hz(), k = (W / 2 - 20) / f, L = Math.hypot(1, k), dist = y => 9.6 * f / Math.max(20, y - hz), D = o.D || dist(X.Y(.93)), aim = o.aim || D + 2.2, near = o.near || D - .3, far = o.far || dist(X.Y(.62)); return {cam: {f, w: W, eye: 9.6}, aim, zone: {near, far, mid: aim}, cap: (d, pw, x) => { d += .93 * pullBack(pw); return 9.6 + (hz - (Math.abs(x) * f / d > 13 ? 92 : 60)) * d / f - RAD * .95; }, walls: [[1 / L, -k / L, 0], [-1 / L, -k / L, 0], [0, 1, -far - 1.8 - RAD], [0, -1, D - 1.5 * RAD]]}; }

  /* 末世的字：出手后 up 秒从暗刻里烧起来；还剩 hi 弧度时别的面开始暗，剩 lo 就暗好（lo 留给最后那点看不出来的颤） */
  const BURN = {up: .15, lo: .06, hi: .5};
  /* 另外三套滚着不烧：离停住还剩 hi 秒，要停的那一面开始压暗、字先亮（就是停稳后的那盏灯，提前点），剩 lo 秒已经点满。城市肚子里那道亮条也跟着让开这一面。停稳那一刻不再换 */
  const FACE = {hi: .5, lo: .1};
  /* 放一把。{v 手指速度, n 点数（没到就是 null，到了叫 num）, vel w 手里那颗这一刻的速度和转速, beat, field, still} */
  function rollBody(X, B, o) {
    const ct = X.ct.slice(), yaw = X.yaw(), c = Math.cos(yaw), s = Math.sin(yaw), yQ = yq(X), R = B.R, F = o.field, fire = B.U.kind.value === 2 && !o.still, face = o.big20 && !fire;   // 镜头会动，骰子的地方不跟着动
    const loc = p => { const x = p[0] - ct[0], z = p[2] - ct[1]; return [x * c - z * s, p[1], x * s + z * c]; }, wor = p => [ct[0] + p[0] * c + p[2] * s, p[1], ct[1] - p[0] * s + p[2] * c], put = (p, q) => { B.m.position.set(...wor(p)); B.m.quaternion.set(...qm(yQ, q)); };
    const p0 = loc(B.m.position.toArray()), v0 = o.vel || [0, 0, 0]; let ms = 0, done = false, lit = false, res; const pr = new Promise(q => { res = q; });
    const beat = (k, d) => { if (k === 'hit') { const w = wor([d.x, 0, d.z]); d = {...d, x: w[0], z: w[2]}; B.kick(.25 + .75 * d.k); } else if (k === 'flick') B.kick(.8); o.beat(k, d); };
    const H = heft({v: o.v, x: [p0[0], Math.max(p0[1], FLATY(R)), p0[2], v0[0] * c - v0[2] * s, v0[1], v0[0] * s + v0[2] * c, ...(o.w || [0, 0, 0]), ...qn(qm(qi(yQ), B.m.quaternion.toArray()))], R, F, avoid: o.avoid, r: rng(Math.random() * 1e9), beat, now: () => performance.now(), launch: o.launch, loose: o.loose, used: o.used}), log = B.log = H.log;
    if (o.n != null) H.num(o.n); o.beat('throw', {power: H.l.power, up: H.l.v[1]}); B.kick(.3 + .4 * H.l.power);
    const end = () => { if (done) return; if (o.still) { if (H.n == null) return; const q = pose(H.n, 0); put([0, FLATY(R), -F.aim], q); } else { if (!H.done && !H.skip()) return; put(...H.pose()); } done = true; const p = loc(B.m.position.toArray()), az = Math.atan2(-p[0], -p[2]); log.got = facing(qm(qi(yQ), B.m.quaternion.toArray()), [Math.sin(az) * Math.cos(READ), Math.sin(READ), Math.cos(az) * Math.cos(READ)])[0]; log.t = ms; B.face(H.n); if (face) B.lit(1); o.beat('settle', {n: H.n, at: B.at2()}); res(H.n); };
    return {promise: pr, get done() { return done; }, heft: H, num: k => H.num(k), skip: end, step(dt) {
      if (done) return; ms += dt; if (o.still) return end(); H.step(dt); put(...H.pose()); if (H.face) B.U.rf.value = H.face;
      if (fire) { const up = ease(clamp(ms / BURN.up, 0, 1)), ro = Math.min(up, ease(clamp((H.rem() - BURN.lo) / (BURN.hi - BURN.lo), 0, 1))); B.burn(up, ro); if (ro < up) B.want('heat', .22 + .28 * ro, 6); }
      if (face) { const u = ease(clamp((FACE.hi - H.left) / (FACE.hi - FACE.lo), 0, 1)); if (u) { B.face(H.n); B.lit(u); } }
      if (o.big20 && !lit && H.n === 20 && H.left < .13) { lit = true; B.face(20); B.want('cr', 1, 30); }
      if (H.done) end(); }};
  }

  const rests = new Set();   // 场上还放着别的骰子时，别停到人家身上
  /* 掷之前的暗刻字：末世、纸本提亮一成（.85 → .60、.45，字芯多 25 上下），站在路上也看得见；一掷出去就回 .85，滚和停稳都不变。
     地面要先量一次骰子多亮来定脚下的深浅（stage.js 的 look1），量完叫 seen() 才提，地面不跟着变 */
  const WAITN = {1: .45, 2: .60};
  function make(X, {D, hidden, luck: luck0}) {
    X.spawn(D, 20, 0); const t = X.toy, R = RAD, n0 = 20, B = body(X, R, n0); B.U.own.value = 1; const wn = WAITN[B.k.kind]; let lift = 0; X.sc.remove(t.m); t.m = B.m; X.sc.add(B.m); X.add(B.gr); t.sh.visible = false; t.r = FLATY(R); t.run = 0; t.home = X.ahead(D, 0);
    let mode = '', act = null, vel = X.V(0, 0, 0), w = [0, 0, 0], held = 0, hot = 0, ext = null, vy = 0, y = 0, sway = [0, 0], tm = 0, crit = 0, off = false; const home = [0, FLATY(R), -D], used = []; B.put(home, pose(n0, 0)); const G = [0, 0, 0];
    if (hidden) B.m.visible = false; else if (!X.still()) { y = 9; vy = 0; mode = 'drop'; }
    let near = B.near = 1; B.small = () => Math.min(1, HAND * X.W() * Math.max(4, -toL(X, B.m.position.toArray())[2]) / (WIDE * RAD * X.f()));
    let turn = null; if (luck0) { B.setLuck(luck0, {ms: 0}); B.put(home, capPose(0)); }
    const o = {
      get pos() { return B.m.position; }, get r() { return FLATY(R); }, get size() { return B.size; }, get home() { return X.toy ? X.toy.home : t.home; }, get log() { return B.log; }, body: B,
      vis(v) { B.m.visible = B.gr.visible = !!v; },
      show() { B.m.visible = true; if (X.still()) return; y = 1.3; vy = 0; mode = 'drop'; B.kick(.8); },   // 从故事里飞进来落地
      slosh(x, y) { B.slosh(x, y); },
      spin(dx, dy) { w[1] += dx * .30; w[0] += dy * .30; const l = Math.hypot(...w); if (l > 13) w = w.map(q => q * 13 / l); },
      /* 拎着：像用一根有劲的皮筋吊着，手先走、骰子后到，停手还会晃两下；里面的光随力气和时间升起来 */
      carry([q, h], dt) { mode = 'held'; const m = B.m.position, K = 190, C = 19, N = Math.max(1, Math.ceil(dt / .008)), s = dt / N, a0 = vel.clone(); for (let i = 0; i < N; i++) { vel.x += ((q[0] - m.x) * K - vel.x * C) * s; vel.y += ((h - m.y) * K - vel.y * C) * s; vel.z += ((q[1] - m.z) * K - vel.z * C) * s; m.x += vel.x * s; m.y += vel.y * s; m.z += vel.z * s; } if (m.y < FLATY(R)) { m.y = FLATY(R); vel.y = Math.max(0, vel.y); } const yaw = X.yaw(), ax = (vel.x - a0.x) * Math.cos(yaw) - (vel.z - a0.z) * Math.sin(yaw), ay = vel.y - a0.y; w[2] -= ax * .35; w[0] -= ay * .22; held += dt; const sp = vel.length(); hot += (clamp(.62 * (1 - Math.exp(-held / 1.1)) + clamp(sp / 34, 0, 1) * .55, 0, 1) - hot) * (1 - Math.exp(-dt * 7)); },
      /* v = 甩出去的速度 [横, 竖]（像素/毫秒），没有就是点一下；n = 要停在几。onBeat：throw / bounce / slow / settle */
      throw(v, n, onBeat, q) { const was = mode; held = 0; mode = 'roll'; B.light(false); if (wn && B.k.kind === 1) B.U.dimN.value = .85; B.tint(null); B.tex(null); B.want('heat', .78, 22); B.kick(1); hot = 0; const beat = onBeat || (() => {}); const hand = [vel.x, vel.y, vel.z], turn0 = was === 'held' ? w.slice() : null, late = q && q.late; act = rollBody(X, B, {v, n: late ? null : n, vel: was === 'held' ? hand : null, w: turn0, beat: (k, d) => { if (k === 'slow') B.want('heat', .5, 3); beat(k, d); }, field: field(X, {D}), avoid: [...rests].filter(q => q.X === X).map(q => { const a = q.at(); return {x: a.x - X.W() / 2, y: a.y - X.hz(), r: a.r}; }), still: X.still(), big20: 1, used}); if (late) { const a = act; setTimeout(() => a.num(n), late); } crit = n === 20 ? 1 : 0; return act.promise.then(q => { mode = 'rest'; near = B.near = 0; ext = null; B.light(true, X.still()); if (crit) B.want('cr', 1, 60); return q; }); },
      seen() { lift = 1; },
      skip() { if (act) act.skip(); },   // 点一下快进：直接到落定，朝向和数字都对
      /* 拎起来又放下：落回原处，转回正面 */
      drop() { mode = 'drop'; held = 0; hot = 0; y = Math.max(.01, B.m.position.y - FLATY(R)); vy = 0; vel.set(0, 0, 0); w = [0, 0, 0]; },
      /* 幸运 n 颗（0～5）。{ms} 多久变完，{burn} 一次烧光 */
      luck(n, q) { return B.setLuck(n, q); },
      /* 原地转身：1～4 把那一面朝人，5 是五瓣围成的那朵朝人，0 转回 20。转到一半再叫，就从那儿接着转 */
      turn(n, q) { n = clamp(Math.round(+n || 0), 0, 5); if (act || mode === 'held' || mode === 'roll') return Promise.resolve(n); const p = toL(X, B.m.position.toArray()), az = Math.atan2(-p[0], -p[2]), b = qm(yq(X), n === 5 ? capPose(az) : pose(n || 20, az)); if (mode === 'rest') { B.light(false); B.tint(null); B.tex(null); mode = ''; } B.face(n || 20); if (turn) turn.res(); if (X.still()) { B.m.quaternion.set(...b); turn = null; return Promise.resolve(n); } return new Promise(res => { turn = {a: B.m.quaternion.toArray(), b, t: 0, d: Math.max(.08, (q && q.ms || 320) / 1000), res: () => res(n)}; }); },
      glow(k) { if (k === 'luck') { /* 翻盘那一刻叫：灰不超过 150 毫秒，金和地上的光一起亮 */ const st = X.still(), up = () => { B.want('ash', 0, 18); B.tint(B.k.lglow, 340); B.want('gold', 1, 14); B.want('lw', 1, 12); B.want('gild', 1, 12); B.want('lit', 1, 14); B.want('fill', 1, 12); B.want('heat', .5, 12); B.want('sm', .85, 12); B.kick(1); B.at(900, () => { B.want('heat', .32, 2); B.want('sm', .6, 2); }); }; B.clear(); if (st) return up(); B.want('ash', .9, 26); B.want('lit', .5, 20); B.want('fill', 0, 24); B.want('heat', 0, 24); B.want('sm', 0, 24); B.at(120, up); return; }
        B.want('ash', 0, 16); B.want('lw', 0, 8); B.want('gild', k === 'crit' || k == null ? 1 : .1, 7); const c = k === 'crit' || k === true && crit ? B.k.crit : k === true ? B.k.ok : k === false ? B.k.no : null; B.tint(c, k === false ? 900 : 560); if (c === B.k.crit && !X.still()) B.U.sw.value = .01; if (k == null) return; B.kick(k ? 1 : .35); B.want('lit', 1, 9); B.want('gold', c === B.k.crit ? 1 : 0); B.want('fill', k ? .9 : .45, 5); B.want('heat', k ? .34 : .12, 4); B.want('sm', k ? .7 : .28, 4); },
      face(a, q) { if (a == null) return B.morph(String(B.num), q && q.ms); return B.morph(a, q && q.ms); },
      heat(k) { ext = k == null ? null : clamp(k, 0, 1); },
      at() { return B.at2(); },
      reset() { B.clear(); B.light(false); B.tint(null); B.tex(null); crit = 0; ext = null; mode = 'rest'; },
      step(dt) { if (off) return; tm += dt; const m = B.m; if (act) { act.step(dt); if (act.done) act = null; }
        let up = 0; if (turn) { turn.t += dt / turn.d; const u = ease(clamp(turn.t, 0, 1)), {a, b} = turn, s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1; if (mode === 'held' || mode === 'roll') { const q = turn; turn = null; q.res(); } else { m.quaternion.set(...qn(a.map((v, i) => v + (b[i] * s - v) * u))); const lo = Math.min(...VX.map(v => qv(m.quaternion.toArray(), v)[1])); up = -lo * R - FLATY(R); if (mode === '') m.position.y = FLATY(R) + up; if (u >= 1) { const q = turn; turn = null; q.res(); } } }
        if (mode === 'drop') { vy -= 62 * dt; y += vy * dt; if (y <= 0) { y = 0; if (vy < -5) { B.kick(clamp(-vy / 24, .2, 1)); vy *= -.34; } else { vy = 0; mode = ''; } } m.position.y = FLATY(R) + y + up; const hw = toW(X, home), k = 1 - Math.exp(-dt * 12); m.position.x += (hw[0] - m.position.x) * k; m.position.z += (hw[2] - m.position.z) * k; }
        if (wn && lift && mode !== 'roll' && mode !== 'rest') B.want('dimN', wn);
        if (mode === 'held') { const l = Math.hypot(...w); if (l > .01) { const q = qm(yq(X), qm(qa(nrm(w), l * dt), qm(qi(yq(X)), m.quaternion.toArray()))); m.quaternion.set(...qn(q)); } w = w.map(q => q * Math.exp(-dt * 2.4)); B.want('heat', .10 + .30 * Math.max(ext || 0, hot), 12); B.want('sm', .22 * Math.max(ext || 0, hot), 10); }
        else if (mode === '' ) { B.want('heat', Math.max(ext || 0, .10 + .05 * Math.sin(tm * 1.9)), 4); }
{ const to = mode === 'roll' || mode === 'rest' ? 0 : 1; near = X.still() ? to : clamp(to, near - dt / OUT, near + dt / IN); B.near = ease(near); }
        B.tick(dt); },
      free() { if (off) return; off = true; B.free(); }
    };
    B.tick(.001); return o;
  }

  /* 静止放在地上的一颗：阿蓬的那颗。自己走自己的钟，不用谁叫它。
     glow：null 平常亮着，true 绿，false 红，'off' 熄下去；heat 再亮一点；hop 蹦一下；roll(n) 原地滚出一个新数 */
  function rest(X, {n, d, x, scale, off: dark}) {
    const R = RAD * (scale || 1), B = body(X, R, n), h = [x || 0, FLATY(R), -d]; X.add(B.m); X.add(B.gr); let raf = 0, on = true, lt = performance.now(), y = 0, vy = 0, act = null, hot = 0, tm = Math.random() * 9, num = n; const stand = q => { B.put([h[0], h[1], h[2]], pose(q, Math.atan2(-h[0], -h[2]))); }; stand(B.num); B.light(!dark, true);
    const f = now => { if (!on) return; raf = requestAnimationFrame(f); if (!B.m.parent) { if (now - lt > 1500) return o.free(); return; } const dt = clamp((now - lt) / 1000, .001, .05); lt = now; tm += dt; if (act) { act.step(dt); if (act.done) act = null; } else if (y > 0 || vy > 0) { vy -= 62 * dt; y += vy * dt; if (y <= 0) { y = 0; B.kick(clamp(-vy / 20, .1, .8)); vy = vy < -5 ? vy * -.34 : 0; } B.m.position.y = h[1] + y; } if (hot) B.kick(hot * .5); B.tick(dt); };
    const o = {X, get n() { return num; }, body: B, at: () => B.at2(), glow(s) { if (s === 'off') { B.want('lit', .3, 4); B.want('fill', .1, 4); B.want('sm', .1, 4); B.want('heat', .06, 4); return; } B.light(true, true); B.tint(s === true ? B.k.ok : s === false ? B.k.no : s === 'crit' ? B.k.crit : null, 620); if (s != null) B.kick(.8); }, heat(k) { hot = clamp(k || 0, 0, 1); }, hop(v) { vy = v || 9; y = Math.max(y, .001); B.kick(.35); },
      roll(q) { if (q == null) q = 1 + Math.floor(Math.random() * 20); const big = +q > 20, k = big ? 20 : +q; B.light(false); B.tint(null); B.tex(null); B.want('heat', .4, 8); const g = PLAN.g, F = field(X, {near: d - 1.2 * R, far: d + 1.2 * R, aim: d}); F.cam.w = 1e4; F.pen = h[0]; F.walls = [[1, 0, h[0] - 2.6 * R], [-1, 0, -h[0] - 2.6 * R], [0, 1, -d - 2.6 * R], [0, -1, d - 2.6 * R]]; act = rollBody(X, B, {n: k, beat: () => {}, field: F, still: X.still(), loose: 1, launch: (v, x, R, r) => ({power: .4, v: [(r() - .5) * 3, Math.sqrt(2 * g * 1.8 * R), (r() - .5) * 3], w: [(r() - .5) * 18, (r() - .5) * 18, (r() - .5) * 18]})}); return act.promise.then(() => { num = q; const p = toL(X, B.m.position.toArray()); h[0] = p[0]; h[2] = p[2]; if (big) B.tex(String(q)); B.light(true); return q; }); },
      free() { if (!on) return; on = false; rests.delete(o); cancelAnimationFrame(raf); if (B.m.parent) X.del(B.m); if (B.gr.parent) X.del(B.gr); B.free(); }};
    rests.add(o); B.tick(.001); raf = requestAnimationFrame(f); return o;
  }
  /* ---------- 骰子的光染到阿蓬身上 ----------
     两盏灯：你那颗、它那颗。每一处毛按自己离灯多远、朝不朝灯算，灯走到哪儿，亮就跟到哪儿；颜色和多亮都直接读那颗骰子，不另外定。
     毛有厚薄：轮廓鼓起来，一缕一缕的明暗当成高低，所以照出来是毛，不是盖一层色。 */
  const DYE_FS = `precision highp float;varying vec2 u;varying vec3 w;uniform sampler2D pet;uniform vec3 p1,p2,c1,c2,rt,nm;uniform float k1,k2,amb;
  float lu(vec2 q){vec4 t=texture2D(pet,q);return dot(t.rgb,vec3(.3,.59,.11))*t.a;}
  vec3 lamp(vec3 P,vec3 c,float k,vec3 n,vec3 tx,float l,float ed,float R){vec3 v=P-w,d=vec3(dot(v,rt),v.y,dot(v,nm));float r=length(d);d/=max(r,.01);float wr=clamp((dot(n,d)+.18)/1.18,0.,1.);float at=1./(1.+pow(r/R,3.4))*exp(-max(0.,w.y-P.y-1.2)/HH);float side=max(0.,dot(normalize(n.xy+1e-4),normalize(d.xy+1e-4)))*ed;return c*k*at*(wr*wr*(tx*.95+vec3(l)*.75+.05)+side*(.45+l)*1.1);}
  void main(){vec4 t=texture2D(pet,u);if(t.a<.12)discard;vec2 e=vec2(.00446,.00454),b=vec2(.0386,.0390);float l=lu(u);
    vec2 g=vec2(lu(u+vec2(e.x,0.))-lu(u-vec2(e.x,0.)),lu(u+vec2(0.,e.y))-lu(u-vec2(0.,e.y)));vec2 a=vec2(texture2D(pet,u+vec2(b.x,0.)).a-texture2D(pet,u-vec2(b.x,0.)).a,texture2D(pet,u+vec2(0.,b.y)).a-texture2D(pet,u-vec2(0.,b.y)).a);
    vec3 n=normalize(vec3(-a*1.05-g*2.6,.62));float ed=clamp(length(a),0.,1.);vec3 o1=lamp(p1,c1,k1,n,t.rgb,l,ed,RR1),o=o1+lamp(p2,c2,k2,n,t.rgb,l,ed,RR2);o*=.45+1.*smoothstep(.05,.6,l);o=.78*(1.-exp(-o*.95));float om=max(o.r,max(o.g,o.b)),hue=clamp((length(c1-vec3(1.,.48,.16))-.05)*3.6,0.,1.)*smoothstep(.0,.55,max(o1.r,max(o1.g,o1.b)));gl_FragColor=vec4(o*t.a,clamp(amb*(1.-clamp(om*1.6,0.,1.))+mix(.50,.74,step(.9,c1.r)*step(c1.g,.4))*hue,0.,.8)*t.a);}`;
  function dye(X, mine, hers) {
    const T = X.T3; let pet = null; X.sc.traverse(o => { if (o.isMesh && o.material && o.material.map && o.material.map.image === X.act.cv && o.renderOrder === 10) pet = o; }); if (!pet) return null; const v = () => ({value: X.V(0, 0, 0)}), U = {pet: {value: pet.material.map}, p1: v(), p2: v(), c1: {value: new T.Color()}, c2: {value: new T.Color()}, k1: {value: 0}, k2: {value: 0}, amb: {value: X.G.t < 3 && new T.Color(X.G.g2).getHSL({}).l > .5 ? .06 : .26}, rt: v(), nm: v()};
    const m = new T.Mesh(pet.geometry, new T.ShaderMaterial({uniforms: U, vertexShader: 'varying vec2 u;varying vec3 w;void main(){u=uv;vec4 q=modelMatrix*vec4(position,1.);w=q.xyz;gl_Position=projectionMatrix*viewMatrix*q;}', fragmentShader: DYE_FS.replace('HH', '2.3').replace('RR1', '9.5').replace('RR2', '4.4'), side: T.DoubleSide, transparent: true, depthWrite: false, depthTest: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor})); m.renderOrder = 10.6; m.frustumCulled = false; pet.add(m);
    const pull = (b, p, c, k, g) => { if (!b || !b.m.parent || !b.m.visible) { k.value *= .8; return; } const q = b.light1; p.value.copy(b.m.position); c.value.copy(q.c.value); const x = Math.max(c.value.r, c.value.g, c.value.b, .01); c.value.multiplyScalar(1 / x); const near = Math.min(1, Math.hypot(b.m.position.x - pet.parent.position.x, b.m.position.z - pet.parent.position.z) / 13); k.value = q.k.value * g * (c.value.r > .9 && c.value.g < .4 ? 1.7 : 1) * (.35 + .65 * near) / (.5 + .7 * (.3 * c.value.r + .59 * c.value.g + .11 * c.value.b)) * clamp(b.m.scale.x / b.R, 0, 1); };
    m.onBeforeRender = () => { pull(mine, U.p1, U.c1, U.k1, 4.5); pull(hers, U.p2, U.c2, U.k2, 2.4); const e = m.matrixWorld.elements, s = Math.hypot(e[0], e[1], e[2]) || 1; U.rt.value.set(e[0] / s, 0, e[2] / s); const z = Math.hypot(e[8], e[10]) || 1; U.nm.value.set(e[8] / z, 0, e[10] / z); };
    return {U, free() { m.parent && m.parent.remove(m); m.material.dispose(); }};
  }
  return {make, rest, dye, _: {rollBody, pullBack, capPose, heft, low, lowAt, body0, run, energy, judge, launch, field, pose, facing, rng, PLAN, NUMF, FC, INR, RAD, qm, qv, qn}};
})();
