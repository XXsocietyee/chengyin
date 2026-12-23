/* 正二十面体刚体，固定步长 1/240 秒，十二个角逐个碰地、碰边。照搬原型 die.js 33～74 行。
   和原型不同的一处：能走几步停一停再接着走，所以真在滚的那颗和「试着往后算」的那些用同一套算法，也不会一帧卡太久。
   坐标以镜头站的地方为原点：x 向右，y 向上，z 朝自己。 */
const {clamp, VX, FC, qv, facing, ang, rng, READ} = require('./geom');
const HZ = 240, REC = 2, MAXREC = 400, MAXT = 3;
const VW = new Float64Array(36), ACT = new Int8Array(12);

/* o: {p, v, q, w, R, g, e 弹性, mu 摩擦, roll, walls:[[nx, nz, d]], seed, on?, last?, buf?} */
function createSim(o) {
  const PL = [[0, 1, 0, 0]].concat(o.walls.map(w => [w[0], 0, w[1], w[2]]));
  return {o, PL, on: o.on ? o.on.slice() : PL.map((p, i) => !i || p[0] * o.p[0] + p[2] * o.p[2] >= p[3] + o.R), p: o.p.slice(), v: o.v.slice(), w: o.w.slice(), q: o.q.slice(), rnd: rng(o.seed), s: 0, k: 0, calm: 0, last: o.last == null ? -9 : o.last, hit: [], buf: o.buf, over: false};
}
/* 走 steps 步；once 为真时，磕到一下就先停下来，回 true */
function run(S, steps, once) {
  const o = S.o, R = o.R, g = o.g, I = .2894 * R * R, h = 1 / HZ, PL = S.PL, on = S.on, rnd = S.rnd, B = S.buf;
  let [px, py, pz] = S.p, [vx, vy, vz] = S.v, [wx, wy, wz] = S.w, [qx, qy, qz, qw] = S.q, s = S.s, calm = S.calm, struck = false;
  for (let e = s + steps; s < e && !struck; s++) {
    if (B && s % REC === 0) { const k = S.k; if (k >= MAXREC) { S.over = true; break; } B.P[k * 3] = px; B.P[k * 3 + 1] = py; B.P[k * 3 + 2] = pz; B.Q[k * 4] = qx; B.Q[k * 4 + 1] = qy; B.Q[k * 4 + 2] = qz; B.Q[k * 4 + 3] = qw; S.k++; }
    vy -= g * h; px += vx * h; py += vy * h; pz += vz * h;
    { const a = h / 2, dx = (wx * qw + wy * qz - wz * qy) * a, dy = (wy * qw + wz * qx - wx * qz) * a, dz = (wz * qw + wx * qy - wy * qx) * a, dw = (-wx * qx - wy * qy - wz * qz) * a; qx += dx; qy += dy; qz += dz; qw += dw; const l = 1 / Math.sqrt(qx * qx + qy * qy + qz * qz + qw * qw); qx *= l; qy *= l; qz *= l; qw *= l; }
    let made = 0, touch = 0, flat = 0;
    for (let c = 0; c < PL.length; c++) {
      const L = PL[c], nx = L[0], ny = L[1], nz = L[2], gap = nx * px + ny * py + nz * pz - L[3];
      if (!on[c]) { if (gap >= R) on[c] = true; continue; }
      if (gap > R) continue;
      if (!made) { made = 1; for (let i = 0; i < 12; i++) { const a = VX[i][0] * R, b = VX[i][1] * R, d = VX[i][2] * R, tx = 2 * (qy * d - qz * b), ty = 2 * (qz * a - qx * d), tz = 2 * (qx * b - qy * a); VW[i * 3] = a + qw * tx + qy * tz - qz * ty; VW[i * 3 + 1] = b + qw * ty + qz * tx - qx * tz; VW[i * 3 + 2] = d + qw * tz + qx * ty - qy * tx; } }
      let pen = 0, big = 0, na = 0;
      for (let i = 0; i < 12; i++) { const dp = gap + nx * VW[i * 3] + ny * VW[i * 3 + 1] + nz * VW[i * 3 + 2]; if (dp < .03) { if (!c) flat++; if (dp <= .004) { ACT[na++] = i; if (!c) touch++; if (dp < pen) pen = dp; } } }
      if (!na) continue;
      for (let it = 0; it < (na > 1 ? 5 : 1); it++) for (let ii = 0; ii < na; ii++) {
        const i = ACT[ii], rx = VW[i * 3], ry = VW[i * 3 + 1], rz = VW[i * 3 + 2], ux = vx + wy * rz - wz * ry, uy = vy + wz * rx - wx * rz, uz = vz + wx * ry - wy * rx, un = ux * nx + uy * ny + uz * nz; if (un >= 0) continue;
        const cx = ry * nz - rz * ny, cy = rz * nx - rx * nz, cz = rx * ny - ry * nx, kn = 1 + (cx * cx + cy * cy + cz * cz) / I, rest = un < -2.2 && !it && s > 20 ? (c ? .5 : o.e * (1 - .35 * Math.min(1, -un / 40)) * (.88 + .24 * rnd())) : 0, J = -(1 + rest) * un / kn; if (J > big) big = J;
        vx += nx * J; vy += ny * J; vz += nz * J; wx += cx * J / I; wy += cy * J / I; wz += cz * J / I;
        const sx = vx + wy * rz - wz * ry, sy = vy + wz * rx - wx * rz, sz = vz + wx * ry - wy * rx, sn = sx * nx + sy * ny + sz * nz, tx = sx - sn * nx, ty = sy - sn * ny, tz = sz - sn * nz, sl = Math.sqrt(tx * tx + ty * ty + tz * tz);
        if (sl > 1e-5) { const ax = tx / sl, ay = ty / sl, az = tz / sl, ex = ry * az - rz * ay, ey = rz * ax - rx * az, ez = rx * ay - ry * ax, F = -Math.min(o.mu * J, sl / (1 + (ex * ex + ey * ey + ez * ez) / I)); vx += ax * F; vy += ay * F; vz += az * F; wx += ex * F / I; wy += ey * F / I; wz += ez * F / I; }
      }
      if (pen < -.004) { const f = -(pen + .003) * .5; px += nx * f; py += ny * f; pz += nz * f; }
      if (big > 1.6 && s - S.last > 7) {
        if (big > 5 && s > 20) { const j = Math.min(3.2, .5 + big * .11); wx = wx * (.86 + .28 * rnd()) + (rnd() - .5) * j; wy = wy * (.8 + .4 * rnd()) + (rnd() - .5) * j; wz = wz * (.86 + .28 * rnd()) + (rnd() - .5) * j; vx += (rnd() - .5) * j * .4; vz += (rnd() - .5) * j * .4; }
        S.hit.push([s * h, big, c]); S.last = s; if (once) struck = true;
      }
    }
    const sp = vx * vx + vy * vy + vz * vz + (wx * wx + wy * wy + wz * wz) * I;
    if (touch) { const d = 1 - (o.roll + (flat >= 3 && sp < 14 ? 16 : 0)) * h; wx *= d; wy *= d; wz *= d; vx *= 1 - .4 * h; vz *= 1 - .4 * h; }
    if (flat >= 3 && sp < .3) { if (++calm > 14) { S.over = true; break; } } else calm = 0;
  }
  S.p = [px, py, pz]; S.v = [vx, vy, vz]; S.w = [wx, wy, wz]; S.q = [qx, qy, qz, qw]; S.s = s; S.calm = calm;
  if (B && s >= HZ * MAXT) S.over = true;
  return struck;
}

const lateral = (cam, d) => cam.w / 2 * d / cam.f;
/* 能停的地方：整颗都在画里，两边留白，不压到别人那颗。给一个想停的点，回最近的合格的点 */
function spot(o, x, d, y) {
  const R = o.R, half = q => lateral(o.cam, q) - R - 16 * q / o.cam.f, lap = (p, q) => { let m = 0; if (o.avoid) { const k = o.cam.f / q, X = p * k, Y = (o.cam.eye - y) * k; for (const a of o.avoid) m = Math.max(m, a.r + R * k + 6 - Math.hypot(X - a.x, Y - a.y)); } return m; };
  let d1 = clamp(d, o.zone.near + R, o.zone.far), x1 = clamp(x, -half(d1), half(d1));
  if (lap(x1, d1) > 0) { let bd = 1e9, bx = x1, bz = d1; for (let j = 0; j <= 16; j++) for (let i = 0; i <= 16; i++) { const q = o.zone.near + R + (o.zone.far - o.zone.near - R) * j / 16, h = half(q), p = -h + 2 * h * i / 16, m = Math.hypot(p - x, q - d) + lap(p, q) * 9; if (m < bd) { bd = m; bx = p; bz = q; } } x1 = bx; d1 = bz; }
  if (o.pen) x1 = clamp(x1, o.pen[0], o.pen[1]);   // 只许在自己那一圈里：平放、转正以后，最外面那个角也不出圈
  return {x: x1, d: d1, lap: lap(x1, d1), out: Math.hypot(x1 - x, d1 - d)};
}
/* 只要停稳了就能用，差多少都记成分：歪了几度、出界多少、压到别人多少。分低的先挑，剩下那点差在滚得快的时候摊掉 */
function judge(s, o) {
  if (s.calm <= 14) return null;
  const n = s.k, t = (n - 1) * REC / HZ, z = -s.p[2], to = spot(o, s.p[0], z, s.p[1]), az0 = Math.atan2(-to.x, to.d), eye = [Math.sin(az0) * Math.cos(READ), Math.sin(READ), Math.cos(az0) * Math.cos(READ)];
  let a = 0, e = 9;
  for (const f of FC) { const m = qv(s.q, f.n); if (Math.abs(m[1] - 1 / 3) > .05) continue; let d = Math.atan2(m[0], m[2]) - az0; d = Math.atan2(Math.sin(d), Math.cos(d)); if (Math.abs(d) < Math.abs(e)) { e = d; a = f.num; } }
  if (!a) return null;
  const yaw = clamp(e, -.2, .2) - e, Q = s.buf.Q, UP = [0, 1, 0], qt = i => [Q[i * 4], Q[i * 4 + 1], Q[i * 4 + 2], Q[i * 4 + 3]], w = i => ang(qt(i), qt(i + 1)) * HZ / REC, top = facing(s.q, UP)[0];
  /* 最后一次翻倒：朝天的那一面最后一次换人，是在哪一刻、翻过棱的时候多慢 */
  let turn = 0, wmin = 99; for (let i = n - 2; i > 0; i--) if (facing(qt(i), UP)[0] !== top) { turn = i; break; }
  for (let i = Math.max(1, turn - 8); i < Math.min(n - 2, turn + 9); i++) wmin = Math.min(wmin, w(i));
  const T = turn * REC / HZ, before = facing(qt(Math.max(0, turn - 26)), eye)[0], iv = s.hit.map((h, i) => i ? h[0] - s.hit[i - 1][0] : h[0]); let mess = 0; for (let i = 2; i < Math.min(6, iv.length); i++) if (iv[i] > iv[i - 1] * 1.3) mess++;
  return {score: to.lap * .06 + to.out * .5 + Math.abs(yaw) * .9 + Math.abs(e) * .5 + clamp((wmin - 1.2) * .16, 0, .7) + mess * .24 + Math.abs(t - o.len) * 1.1 + Math.max(0, t - T - .55) * .9 + Math.max(0, o.minT - T) * .9 + s.hit.reduce((q, h) => q + (h[2] === 3 ? h[1] * .03 : 0), 0) + (s.hit.length < 5 ? .3 : 0) + (before === a ? .25 : 0), face: a, turn, before: qt(Math.max(0, turn - 14)), mid: qt(turn), eye, yaw, shift: [to.x - s.p[0], 0, z - to.d], n, t, hit: s.hit, p: s.p, q: s.q};
}
/* 分几帧找：每次最多走 steps 步、最多 ms 毫秒，够好就停 */
function seek(o, buf) {
  let best = null, tried = 0, cur = null;
  return {o, get best() { return best; }, get tried() { return tried; },
    step(steps, ms, now) {
      const t0 = now();
      while (steps > 0 && tried < 240 && (!best || best.score > .4)) {
        if (!cur) cur = createSim({...o, seed: o.seed + tried * 7919 | 0, buf});
        const s0 = cur.s; run(cur, 60); steps -= Math.max(1, cur.s - s0);
        if (cur.over) { tried++; const j = judge(cur, o); if (j && (!best || j.score < best.score)) best = {...j, P: buf.P.slice(0, j.n * 3), Q: buf.Q.slice(0, j.n * 4)}; cur = null; }
        if (now() - t0 > ms) break;
      }
      return best;
    }};
}
const buffer = () => ({P: new Float32Array(3 * MAXREC), Q: new Float32Array(4 * MAXREC)});
module.exports = {HZ, REC, createSim, run, seek, spot, judge, buffer};
