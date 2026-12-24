/* 骰子这一颗：长什么样、怎么被拎起来、怎么滚、停下以后怎么亮。【骰子组】
   DIE.make(X, {D, hidden, luck}) → 玩家那颗的把手；DIE.rest(X, {n, d, x, scale}) → 放在地上的一颗（阿蓬的）。dice.js 和 win.js 只通过口子用它，不碰里面。
   给 dice.js / 23 号的口子（名字定了不改）。throw(v, n, onBeat) 里 onBeat(名字, 数)：
     throw {power 0..1, up 出手时往上的速度}   top {} 到最高点   settle {n, at} 停稳
     hit {i 第几下（从 0 起）, k 这一下的力 0..1（第一下 1，按真实冲量算，后面只会更小）, wall 是不是撞边, x, z 世界坐标, v 撞上去那一刻的速度}
     spin {} 结果没到，立在一个角上转起来了   flick {} 宠物碰到它、又抛起来的那一刻（之后的 hit 从 i=0、k=1 重新数）
     body.lift 每一帧离地几颗高（一颗 = 2R，贴地是 0，手里拎着也算）
   口子：pos r home show spin carry throw(v, n, onBeat) glow(true/false/null/'crit'/'luck') luck(0~5, {ms, burn}) turn(0~5, {ms}) face(字, {ms}) heat(0~1) at() reset step free */
const DIE = (() => {
  /* ---------- 滚动：先在后台把这一把算完，再照着放 ----------
     正二十面体刚体，固定步长 1/240 秒，十二个角逐个碰地、碰边。坐标以站的地方为原点：x 向右，y 向上，z 朝着自己（越小越远）。
     终点数不参与计算：二十面体转一个对称角度外形完全一样，所以算完以后换一套等价的编号，朝玩家那一面就是 n —— 全程没有任何一下硬扭。 */
  const PHI = (1 + Math.sqrt(5)) / 2, HZ = 240, REC = 2;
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

  /* o: {p,v,q,w,R,g,e 弹性,mu 摩擦,walls:[[nx,nz,d]] 能活动的一侧是 n·p >= d, seed} → {n 帧数, P, Q, hit:[[时刻,力,哪面]], q 最后朝向, p} */
  const BUF = {P: new Float32Array(3 * 900), Q: new Float32Array(4 * 900)}, VW = new Float64Array(36), ACT = new Int8Array(12);
  function sim(o) {
    const R = o.R, g = o.g, I = .2894 * R * R, h = 1 / HZ, rnd = rng(o.seed), P = BUF.P, Q = BUF.Q, hit = [], N = Math.floor(HZ * (o.max || 3)); let [px, py, pz] = o.p, [vx, vy, vz] = o.v, [wx, wy, wz] = o.w, [qx, qy, qz, qw] = o.q, k = 0, calm = 0, air = 1, last = -9, wall = 0;
    const PL = [[0, 1, 0, 0, 0]].concat(o.walls.map(w => [w[0], 0, w[1], w[2], 1])), on = PL.map(p => !p[4] || p[0] * px + p[2] * pz >= p[3] + R);
    for (let s = 0; s <= N; s++) {
      if (s % REC === 0) { P[k * 3] = px; P[k * 3 + 1] = py; P[k * 3 + 2] = pz; Q[k * 4] = qx; Q[k * 4 + 1] = qy; Q[k * 4 + 2] = qz; Q[k * 4 + 3] = qw; k++; }
      vy -= g * h; px += vx * h; py += vy * h; pz += vz * h;
      { const a = h / 2, dx = (wx * qw + wy * qz - wz * qy) * a, dy = (wy * qw + wz * qx - wx * qz) * a, dz = (wz * qw + wx * qy - wy * qx) * a, dw = (-wx * qx - wy * qy - wz * qz) * a; qx += dx; qy += dy; qz += dz; qw += dw; const l = 1 / Math.sqrt(qx * qx + qy * qy + qz * qz + qw * qw); qx *= l; qy *= l; qz *= l; qw *= l; }
      let made = 0, touch = 0, flat = 0;
      for (let c = 0; c < PL.length; c++) { const L = PL[c], nx = L[0], ny = L[1], nz = L[2], gap = nx * px + ny * py + nz * pz - L[3]; if (!on[c]) { if (gap >= R) on[c] = true; continue; } if (gap > R) continue; if (!made) { made = 1; for (let i = 0; i < 12; i++) { const a = VX[i][0] * R, b = VX[i][1] * R, d = VX[i][2] * R, tx = 2 * (qy * d - qz * b), ty = 2 * (qz * a - qx * d), tz = 2 * (qx * b - qy * a); VW[i * 3] = a + qw * tx + qy * tz - qz * ty; VW[i * 3 + 1] = b + qw * ty + qz * tx - qx * tz; VW[i * 3 + 2] = d + qw * tz + qx * ty - qy * tx; } }
        let pen = 0, big = 0, na = 0; for (let i = 0; i < 12; i++) { const dp = gap + nx * VW[i * 3] + ny * VW[i * 3 + 1] + nz * VW[i * 3 + 2]; if (dp < .03) { if (!c) flat++; if (dp <= .004) { ACT[na++] = i; if (!c) touch++; if (dp < pen) pen = dp; } } } if (!na) continue; for (let it = 0; it < (na > 1 ? 5 : 1); it++) for (let ii = 0; ii < na; ii++) { const i = ACT[ii], rx = VW[i * 3], ry = VW[i * 3 + 1], rz = VW[i * 3 + 2]; const ux = vx + wy * rz - wz * ry, uy = vy + wz * rx - wx * rz, uz = vz + wx * ry - wy * rx, un = ux * nx + uy * ny + uz * nz; if (un >= 0) continue; const cx = ry * nz - rz * ny, cy = rz * nx - rx * nz, cz = rx * ny - ry * nx, kn = 1 + (cx * cx + cy * cy + cz * cz) / I, rest = un < -2.2 && !it && s > 20 ? (c ? .5 : o.e * (1 - .35 * Math.min(1, -un / 40)) * (.88 + .24 * rnd())) : 0, J = -(1 + rest) * un / kn; if (J > big) big = J;
          vx += nx * J; vy += ny * J; vz += nz * J; wx += cx * J / I; wy += cy * J / I; wz += cz * J / I;
          const sx = vx + wy * rz - wz * ry, sy = vy + wz * rx - wx * rz, sz = vz + wx * ry - wy * rx, sn = sx * nx + sy * ny + sz * nz, tx = sx - sn * nx, ty = sy - sn * ny, tz = sz - sn * nz, sl = Math.sqrt(tx * tx + ty * ty + tz * tz); if (sl > 1e-5) { const ax = tx / sl, ay = ty / sl, az = tz / sl, ex = ry * az - rz * ay, ey = rz * ax - rx * az, ez = rx * ay - ry * ax, F = -Math.min(o.mu * J, sl / (1 + (ex * ex + ey * ey + ez * ez) / I)); vx += ax * F; vy += ay * F; vz += az * F; wx += ex * F / I; wy += ey * F / I; wz += ez * F / I; } }
        if (pen < -.004) { const f = -(pen + .003) * .5; px += nx * f; py += ny * f; pz += nz * f; }
        if (big > 1.6 && s - last > 7) { if (big > 5 && s > 20) { const j = Math.min(3.2, .5 + big * .11); wx = wx * (.86 + .28 * rnd()) + (rnd() - .5) * j; wy = wy * (.8 + .4 * rnd()) + (rnd() - .5) * j; wz = wz * (.86 + .28 * rnd()) + (rnd() - .5) * j; vx += (rnd() - .5) * j * .4; vz += (rnd() - .5) * j * .4; } hit.push([s * h, big, c]); last = s; } }
      const sp = vx * vx + vy * vy + vz * vz + (wx * wx + wy * wy + wz * wz) * I; if (touch) { const d = 1 - (o.roll + (flat >= 3 && sp < 14 ? 16 : 0)) * h; wx *= d; wy *= d; wz *= d; vx *= 1 - .4 * h; vz *= 1 - .4 * h; } if (flat >= 3 && sp < .3) { if (++calm > 14) break; } else calm = 0;
    }
    return {n: k, hit, p: [px, py, pz], q: [qx, qy, qz, qw], calm: calm > 14, t: (k - 1) * REC / HZ};
  }

  /* 挑一把：起手（位置、速度、转速）全由玩家那一下决定，落地以前每一种都一样；不一样的只有地面那点不平。
     从里面挑一把停得住、停得正、收得漂亮的。cam: {f, hz, eye}，zone: {l, r, near, far}（离人多远，单位和世界一致） */
  const PLAN = {g: 50, e: .74, mu: .28, roll: .25};
  function launch(v, p, R, r, mid) {   // v 是手指速度（像素/毫秒），没有就是点了一下按钮；力气决定抛多高、转多快、滚多久
    const tap = !v || Math.hypot(v[0], v[1]) < .12, pw = tap ? .34 + r() * .22 : clamp(Math.hypot(v[0], v[1]) / 2.6, .08, 1), sx = tap ? (r() - .5) * 1.1 : v[0], fwd = tap ? pw : clamp(-v[1] / 2.6, 0, 1) * .8 + pw * .2, fw = clamp((mid || 20) + p[2], -4, 7) * .55 + 5 * fwd, vx = clamp(sx * 6.5, -13, 13) - (tap ? p[0] * .5 : 0), up = (p[1] > R * 2 ? 6 : 13) + 9 * pw - Math.max(0, p[1] - R * 3) * .8, k = 1.1 + 1.5 * pw + .8 * (r() - .5);
    return {power: pw, v: [vx, up, -fw], w: [-fw / R * k - (r() - .3) * 8 * pw, (r() - .5) * 9, -vx / R * k - (r() - .5) * 10]};
  }
  const lateral = (cam, d) => 195 * (cam.w / 390) * d / cam.f;
  /* 只要停稳了就能用，差多少都记成分：歪了几度、出界多少、压到别人多少。分低的先挑，剩下那点差在滚得快的时候摊掉（见 lock） */
  function judge(s, o) {
    if (!s.calm) return null; const R = o.R, z = -s.p[2], half = d => lateral(o.cam, d) - R - 16 * d / o.cam.f, over = (p, d) => Math.max(0, o.zone.near + R - d, d - o.zone.far) + Math.max(0, Math.abs(p) - half(d)); let x1 = s.p[0], z1 = z; const lapAt = (p, d) => { let m = 0; if (o.avoid) { const k = o.cam.f / d, x = p * k, y = (o.cam.eye - s.p[1]) * k; for (const a of o.avoid) m = Math.max(m, a.r + R * k + 6 - Math.hypot(x - a.x, y - a.y)); } return m; };
    z1 = clamp(z1, o.zone.near + R, o.zone.far); x1 = clamp(x1, -half(z1), half(z1)); if (lapAt(x1, z1) > 0) { /* 会压到阿蓬那颗：在能停的范围里找离原处最近、又不压着的一处 */ let bd = 1e9, bx = x1, bz = z1; for (let j = 0; j <= 16; j++) for (let i = 0; i <= 16; i++) { const d = o.zone.near + R + (o.zone.far - o.zone.near - R) * j / 16, h = half(d), p = -h + 2 * h * i / 16, m = Math.hypot(p - s.p[0], d - z) + lapAt(p, d) * 9; if (m < bd) { bd = m; bx = p; bz = d; } } x1 = bx; z1 = bz; } const lap = lapAt(x1, z1), out = Math.hypot(x1 - s.p[0], z1 - z);
    const az0 = Math.atan2(-x1, z1), eye = [Math.sin(az0) * Math.cos(READ), Math.sin(READ), Math.cos(az0) * Math.cos(READ)]; let a = 0, e = 9; for (const f of FC) { const n = qv(s.q, f.n); if (Math.abs(n[1] - 1 / 3) > .05) continue; let d = Math.atan2(n[0], n[2]) - az0; d = Math.atan2(Math.sin(d), Math.cos(d)); if (Math.abs(d) < Math.abs(e)) { e = d; a = f.num; } } if (!a) return null; const yaw = clamp(e, -.2, .2) - e;
    /* 最后一次翻倒：朝天的那一面最后一次换人，是在哪一刻、翻过棱的时候多慢 */
    const Q = BUF.Q, UP = [0, 1, 0], qt = i => [Q[i * 4], Q[i * 4 + 1], Q[i * 4 + 2], Q[i * 4 + 3]], w = i => ang(qt(i), qt(i + 1)) * HZ / REC, top = facing(s.q, UP)[0]; let turn = 0, wmin = 99; for (let i = s.n - 2; i > 0; i--) if (facing(qt(i), UP)[0] !== top) { turn = i; break; } for (let i = Math.max(1, turn - 8); i < Math.min(s.n - 2, turn + 9); i++) wmin = Math.min(wmin, w(i));
    const T = turn * REC / HZ, before = facing(qt(Math.max(0, turn - 26)), eye)[0], iv = s.hit.map((h, i) => i ? h[0] - s.hit[i - 1][0] : h[0]); let mess = 0; for (let i = 2; i < Math.min(6, iv.length); i++) if (iv[i] > iv[i - 1] * 1.3) mess++;
    return {score: lap * .06 + out * .5 + Math.abs(yaw) * .9 + Math.abs(e) * .5 + clamp((wmin - 1.2) * .16, 0, .7) + mess * .24 + Math.abs(s.t - o.len) * 1.1 + Math.max(0, s.t - T - .55) * .9 + Math.max(0, 1.05 + .45 * (o.pw || .4) - T) * .9 + s.hit.reduce((q, h) => q + (h[2] === 3 ? h[1] * .03 : 0), 0) + (s.hit.length < 5 ? .3 : 0) + (before === a ? .25 : 0), face: a, turn, before: qt(Math.max(0, turn - 14)), mid: qt(turn), eye, T, wmin, yaw, shift: [x1 - s.p[0], 0, z - z1], az0};
  }
  /* 分几帧找：每次 step(毫秒) 找一会儿，够好就停 */
  function seek(o) {
    let best = null, tried = 0; const keep = (s, j) => { best = {...j, n: s.n, t: s.t, hit: s.hit, p: s.p, q: s.q, P: BUF.P.slice(0, s.n * 3), Q: BUF.Q.slice(0, s.n * 4)}; };
    return {get best() { return best; }, get tried() { return tried; }, step(ms, max) { const t0 = performance.now(); while (tried < (max || 400) && (!best || best.score > .4)) { const s = sim({...o, seed: o.seed + tried * 7919}); tried++; const j = judge(s, o); if (j && (!best || j.score < best.score)) keep(s, j); if (performance.now() - t0 > ms) break; } return best; }};
  }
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
    const GD = THUD.dirOf(ph().dataset.look || 'stardust'), GU = {sv: {value: new T.Vector4(0, 0, 1, 1)}, sw: {value: new T.Vector2(.14, 1)}, vp: VP, k: {value: 0}, y: {value: 0}, so: {value: X.G.t === 3 ? 0 : X.G.t === 1 ? .8 : .62}, lt: {value: X.G.t === 0 ? .55 : 0}, c: {value: v3(k.glow)}, s: {value: v3(X.G.sh).lerp(v3('#3a2210'), X.G.t === 0 && X.G.so < .4 ? .72 : 0)}} /* 浅纸上的影子偏暖，不是一块灰 */, gr = new T.Mesh(new T.PlaneGeometry(12, 12).rotateX(-Math.PI / 2), new T.ShaderMaterial({uniforms: GU, vertexShader: GV, fragmentShader: GF, transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor})); gr.renderOrder = -2; gr.frustumCulled = false;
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
  /* 能停的地方：整颗都在画里，离按钮和阿蓬那颗都有余量。四条看不见的边，撞上会弹回来 */
  function field(X, o) { const f = X.f(), W = X.W(), hz = X.hz(), k = (W / 2 - (o && o.m || 12)) / f, L = Math.hypot(1, k), dy = y => 9.6 * f / Math.max(20, y - hz), near = o && o.near || dy(X.Y(.885)), far = o && o.far || (9.6 - 1.4) * f / Math.max(20, X.Y(.57) - hz); return {cam: {f, w: W, eye: 9.6}, zone: {near, far}, walls: [[1 / L, -k / L, 0], [-1 / L, -k / L, 0], [0, 1, -far - 1.8], [0, -1, near]]}; }

  /* 末世的字：出手后 up 秒从暗刻里烧起来；还剩 hi 弧度时别的面开始暗，剩 lo 就暗好（lo 留给最后那点看不出来的颤） */
  const BURN = {up: .15, lo: .06, hi: .5};
  /* 另外三套滚着不烧：离停住还剩 hi 秒，要停的那一面开始压暗、字先亮（就是停稳后的那盏灯，提前点），剩 lo 秒已经点满。城市肚子里那道亮条也跟着让开这一面。停稳那一刻不再换 */
  const FACE = {hi: .5, lo: .1};
  /* 放一把。n 已经定了，这里只负责让它自己滚到 n */
  function rollBody(X, B, o) {   // {v, n, beat, field, still}
    const p0 = toL(X, B.m.position.toArray()), qw = B.m.quaternion.toArray(), q0 = qn(qm(qi(yq(X)), qw)), R = B.R, F = o.field, r = rng(Math.random() * 1e9), l = o.launch ? o.launch(p0, r) : launch(o.v, p0, R, r, (F.zone.near + R + F.zone.far) / 2); if (p0[1] < FLATY(R)) p0[1] = FLATY(R);
    const spec = {...PLAN, e: PLAN.e + .1 * (l.power - .4), p: p0, v: l.v, w: l.w, q: q0, R, walls: F.walls, cam: F.cam, zone: F.zone, avoid: o.avoid, pw: l.power, seed: Math.floor(r() * 1e9), len: o.len || 1.7 + 1.3 * l.power + .45 * clamp(o.tense || 0, 0, 1)}, first = sim(spec), P0 = BUF.P.slice(0, first.n * 3), Q0 = BUF.Q.slice(0, first.n * 4), S = seek(spec); let hitAt = (first.hit.find(h => h[0] > .084) || [.3])[0], plan = null, t = 0, hi = 0, idx = 0, slow = 0, done = false, ms = 0, topped = 0, j0 = 0, j1 = 1, res; const pr = new Promise(q => { res = q; }), top = () => { if (!topped) { topped = 1; o.beat('top', {}); } }, log = B.log = {power: l.power, d: [], hits: [], w: []};
    const fire = B.U.kind.value === 2 && !o.still, face = o.big20 && !fire; B.U.rf.value = o.n; o.beat('throw', {power: l.power, up: l.v[1]}); B.kick(.3 + .4 * l.power);
    const lock = () => { let b = S.best || S.step(30, 60); for (let i = 1; i < 12 && !b; i++) b = seek({...spec, seed: spec.seed + i * 99991, roll: PLAN.roll + i * .5, e: PLAN.e - i * .04}).step(12, 60); plan = b; log.tried = S.tried; if (!b) return;
      /* 歪掉的角度、出去的那一截：从第一次磕地起，趁它转得快的时候一点点摊进去，慢下来之前就摊完 */
      b.c0 = hitAt; b.c1 = Math.max(hitAt + .35, Math.min((b.turn - 50) * REC / HZ, b.t - .5)); b.c1 = Math.min(b.c1, b.t - .3); if (b.c1 < b.c0 + .15) { b.c0 = Math.min(b.c0, b.t - .2); b.c1 = b.t - .02; }
      /* 编号换一套等价的：物理上停在朝玩家的那一面，写着的就是 n */
      const f = NUMF[b.face], up = [0, 1, 2].map(z => qm(qa(f.n, z * Math.PI * 2 / 3), frm(f))).sort((x, y) => qv(qm(b.q, y), [0, 1, 0])[1] - qv(qm(b.q, x), [0, 1, 0])[1])[0]; b.S = qm(up, qi(frm(NUMF[o.n])));
      /* 最后那半度也不硬扭：把「差一点点没贴平」摊到最后四分之一秒里 */
      const dn = FC.reduce((a, c) => { const y = qv(b.q, c.n)[1]; return y < a[1] ? [c, y] : a; }, [null, 9])[0], u = qv(b.q, dn.n), ax = crs(u, [0, -1, 0]), s = Math.hypot(...ax); b.fix = s < 1e-6 ? null : [nrm(ax), Math.asin(Math.min(1, s))];
      /* 放得快慢：最后一次翻棱的前后放慢，慢到看得清是哪几个数在争 */
      const N = b.n, rate = new Float32Array(N), w = i => ang([b.Q[i * 4], b.Q[i * 4 + 1], b.Q[i * 4 + 2], b.Q[i * 4 + 3]], [b.Q[i * 4 + 4], b.Q[i * 4 + 5], b.Q[i * 4 + 6], b.Q[i * 4 + 7]]) * HZ / REC, T = b.turn; for (let i = 0; i < N; i++) { const d = (i - T) * REC / HZ, win = ease(clamp(d < 0 ? (d + .34) / .2 : (.12 - d) / .1, 0, 1)); rate[i] = 1 - win * (1 - clamp(1.7 / Math.max(.4, w(Math.min(N - 2, i))), .3, .7)); } const sm = new Float32Array(N); for (let i = 0; i < N; i++) { let a = 0, c = 0; for (let j = Math.max(0, i - 9); j <= Math.min(N - 1, i + 9); j++) { a += rate[j]; c++; } sm[i] = a / c; }
      /* 总长卡在 2～3.45 秒：第一次磕地以后整体快一点或慢一点，慢慢换挡，看不出来 */
      const h0 = hitAt * HZ / REC, sum = k => { let t = hitAt; for (let i = Math.ceil(h0); i < N; i++) t += REC / HZ / (sm[i] * (1 + (k - 1) * clamp((i - h0) / 30, 0, 1))); return t; }, all = sum(1), aim = clamp(all, 2.04, 3.42); if (Math.abs(all - aim) > .01) { let lo = .5, hi = 1.6; for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2; if (sum(m) > aim) lo = m; else hi = m; } for (let i = Math.ceil(h0); i < N; i++) sm[i] *= 1 + (lo - 1) * clamp((i - h0) / 30, 0, 1); } b.rate = sm;
      /* 从这一格到停住还要转多少（弧度）：只会越来越小，停住正好是 0。别的面的火照它来，骰子越慢火越小，不会忽明忽暗 */
      if (fire) { const a = b.rem = new Float32Array(N); for (let i = N - 2; i >= 0; i--) a[i] = a[i + 1] + w(i) * REC / HZ; }
      if (face) { const a = b.left = new Float32Array(N); for (let i = N - 2; i >= 0; i--) a[i] = a[i + 1] + REC / HZ / sm[i]; }   // 从这一格到停住还有几秒
      const nm = q => facing(qm(q, b.S), b.eye), A = nm(b.before), M = nm(b.mid); b.near = [...new Set([A[0], M[0], M[1], o.n])].filter(x => x !== o.n).slice(0, 2).concat(o.n); b.slowAt = Math.max(.1, (T - 36) * REC / HZ); };
    
    const show = (Pp, Qq, tt, Sx, end) => { const x = clamp(tt * HZ / REC, 0, end - 1.001), i = Math.floor(x), k = x - i, a = [Qq[i * 4], Qq[i * 4 + 1], Qq[i * 4 + 2], Qq[i * 4 + 3]], b = [Qq[i * 4 + 4], Qq[i * 4 + 5], Qq[i * 4 + 6], Qq[i * 4 + 7]], sg = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1; let q = qn([0, 1, 2, 3].map(j => a[j] + (b[j] * sg - a[j]) * k)), p = [0, 1, 2].map(j => Pp[i * 3 + j] + (Pp[i * 3 + 3 + j] - Pp[i * 3 + j]) * k); if (plan && Pp === plan.P) { const u = ease(clamp((tt - (plan.t - .25)) / .25, 0, 1)); if (plan.fix) q = qm(qa(plan.fix[0], plan.fix[1] * u), q); p[1] += (FLATY(R) - p[1]) * u; const c = ease(clamp((tt - plan.c0) / (plan.c1 - plan.c0), 0, 1)); if (c) { q = qm(qa([0, 1, 0], plan.yaw * c), q); p[0] += plan.shift[0] * c; p[2] += plan.shift[2] * c; } } if (Sx) q = qm(q, Sx); B.put(p, q); return q; };
    const end = () => { if (done) return; done = true; if (!plan) lock(); let q; if (plan) q = show(plan.P, plan.Q, plan.t, plan.S, plan.n); else { const d = (F.zone.near + R + F.zone.far) / 2; q = pose(o.n, 0); B.put([0, FLATY(R), -d], q); log.bail = 1; } log.got = facing(q, plan ? plan.eye : [0, Math.sin(READ), Math.cos(READ)])[0]; log.t = ms; log.sim = plan ? plan.t : 0; log.near = plan ? plan.near : [o.n]; B.face(o.n); if (face) B.lit(1); o.beat('settle', {n: o.n, at: B.at2()}); res(o.n); };
    return {promise: pr, get done() { return done; }, skip: end, step(dt) { if (done) return; if (o.still || ms > 4) return end(); ms += dt; const c0 = performance.now(); if (!plan) { S.step(3.5, 220); const nx = t + dt; if (nx >= hitAt) { lock(); if (!plan) return end(); B.kick(.5); } } 
      t += dt * (plan ? plan.rate[Math.min(plan.n - 1, Math.floor(t * HZ / REC))] : 1); const q = plan ? show(plan.P, plan.Q, t, plan.S, plan.n) : show(P0, Q0, t, null, first.n); if (fire) { const up = ease(clamp(ms / BURN.up, 0, 1)), x = plan ? clamp(t * HZ / REC, 0, plan.n - 1) : 0, i = Math.floor(x), a = plan ? plan.rem[i] + (plan.rem[Math.min(plan.n - 1, i + 1)] - plan.rem[i]) * (x - i) : 9, ro = Math.min(up, ease(clamp((a - BURN.lo) / (BURN.hi - BURN.lo), 0, 1))); B.burn(up, ro); if (ro < up) B.want('heat', .22 + .28 * ro, 6); }
      if (face && plan) { const u = ease(clamp((FACE.hi - plan.left[Math.min(plan.n - 1, Math.floor(clamp(t, 0, plan.t) * HZ / REC))]) / (FACE.hi - FACE.lo), 0, 1)); if (u) { B.face(o.n); B.lit(u); } }
      if (log.q) log.w.push(ang(log.q, q) / dt * 57.3, dt); log.last = log.q ? ang(log.q, q) * 57.3 : 0; log.q = q; log.d.push(performance.now() - c0);
      if (t * PLAN.g >= l.v[1]) top(); const H = (plan || first).hit; while (idx < H.length && H[idx][0] <= t) { const v = clamp(H[idx][1] / 26, .06, 1); if (H[idx][0] > .05) { log.hits.push(ms); B.kick(.25 + v * .75); top(); j0 = j0 || H[idx][1]; o.beat('hit', {i: hi++, k: j1 = Math.min(j1, H[idx][1] / j0), wall: H[idx][2] > 0, x: B.m.position.x, z: B.m.position.z, v: H[idx][1]}); } idx++; }
      if (plan && !slow && t >= plan.slowAt) { slow = 1; log.slow = ms; o.beat('slow', {near: plan.near}); } if (plan && o.n === 20 && o.big20 && t > plan.t - .13) { B.face(20); B.want('cr', 1, 30); } if (plan && t >= plan.t) end(); }};
  }

  const rests = new Set();   // 场上还放着别的骰子时，别停到人家身上
  /* 掷之前的暗刻字：末世、纸本提亮一成（.85 → .60、.45，字芯多 25 上下），站在路上也看得见；一掷出去就回 .85，滚和停稳都不变。
     地面要先量一次骰子多亮来定脚下的深浅（stage.js 的 look1），量完叫 seen() 才提，地面不跟着变 */
  const WAITN = {1: .45, 2: .60};
  function make(X, {D, hidden, luck: luck0}) {
    X.spawn(D, 20, 0); const t = X.toy, R = RAD, n0 = 20, B = body(X, R, n0); B.U.own.value = 1; const wn = WAITN[B.k.kind]; let lift = 0; X.sc.remove(t.m); t.m = B.m; X.sc.add(B.m); X.add(B.gr); t.sh.visible = false; t.r = FLATY(R); t.run = 0; t.home = X.ahead(D, 0);
    let mode = '', act = null, vel = X.V(0, 0, 0), w = [0, 0, 0], held = 0, hot = 0, ext = null, vy = 0, y = 0, sway = [0, 0], tm = 0, crit = 0, off = false; const home = [0, FLATY(R), -D]; B.put(home, pose(n0, 0)); const G = [0, 0, 0];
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
      throw(v, n, onBeat, q) { held = 0; mode = 'roll'; B.light(false); if (wn && B.k.kind === 1) B.U.dimN.value = .85; B.tint(null); B.tex(null); B.want('heat', .78, 22); B.kick(1); hot = 0; const beat = onBeat || (() => {}); act = rollBody(X, B, {v, n, tense: q && q.tense, beat: (k, d) => { if (k === 'slow') B.want('heat', .5, 3); beat(k, d); }, field: field(X, {far: (9.6 - 1.4) * X.f() / Math.max(20, X.Y(.655) - X.hz())}), avoid: [...rests].filter(q => q.X === X).map(q => { const a = q.at(); return {x: a.x - X.W() / 2, y: a.y - X.hz(), r: a.r + 52}; }), still: X.still(), big20: 1}); crit = n === 20 ? 1 : 0; return act.promise.then(q => { mode = 'rest'; near = B.near = 0; ext = null; B.light(true, X.still()); if (crit) B.want('cr', 1, 60); return q; }); },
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
      roll(q) { if (q == null) q = 1 + Math.floor(Math.random() * 20); const big = +q > 20, k = big ? 20 : +q; B.light(false); B.tint(null); B.tex(null); B.want('heat', .4, 8); const F = field(X, {near: d - 3.2 * R, far: d + 1.6 * R}); F.walls[0] = [1, 0, h[0] - 2.6 * R]; F.walls[1] = [-1, 0, -h[0] - 2.6 * R]; act = rollBody(X, B, {n: k, beat: () => {}, field: F, still: X.still(), len: 1.3, launch: (p, r) => ({power: .4, v: [(r() - .5) * 5, 15 * Math.sqrt(R / RAD), (r() - .5) * 4], w: [(r() - .5) * 26, (r() - .5) * 10, (r() - .5) * 26]})}); return act.promise.then(() => { num = q; const p = toL(X, B.m.position.toArray()); h[0] = p[0]; h[2] = p[2]; if (big) B.tex(String(q)); B.light(true); return q; }); },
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
  return {make, rest, dye, _: {rollBody, capPose, sim, seek, judge, launch, field, pose, facing, rng, PLAN, NUMF, FC, INR, RAD, BUF, qm, qv}};
})();
