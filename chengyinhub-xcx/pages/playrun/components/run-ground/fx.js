/* 地上和空中的小东西：脚印、影子、扬尘、雪、星点、雨圈、一圈一圈的水纹。只收 ctx 和数据。
   位置用地面长度 {X, s}（见 lens.js）。数量都有上限；reduced 时一样都不动。 */
const { EYE, focal, yOfD, dOfY, pxAt } = require('./lens.js');
const { rgba, WHITE } = require('./themes.js');
const { H, rng, step } = require('./noise.js');
const { melt, S0 } = require('./ground.js');
const MAX = { foot: 30, puff: 40, dust: 170, star: 1500, rain: 420, ring: 4, halo: 6, glint: 120 };
const FOG = [70, 300], LIFT = { foot: .06, halo: .1, pet: .08, thing: .05 };   // 远处发雾；贴地的几样离地一丝，照原型
const fog = d => step(FOG[0], FOG[1], d);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
function createFx(make) {
  const foot = [], puff = [], ring = [], halo = [], spr = {}, r = rng(77); let n = 0, side = 1, walk = 0, dust = null, star = null, drops = null, glint = null;
  const soft = c => { const k = String(c); if (spr[k]) return spr[k]; const m = make(64, 64), x = m.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, rgba(c, 1)); g.addColorStop(.35, rgba(c, .55)); g.addColorStop(1, rgba(c, 0)); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return spr[k] = m; };
  const hoop = c => { const k = 'o' + c; if (spr[k]) return spr[k]; const m = make(32, 32), x = m.getContext('2d'); x.strokeStyle = rgba(c, 1); x.lineWidth = 2.6; x.beginPath(); x.arc(16, 16, 13.8, 0, 6.2832); x.stroke(); return spr[k] = m; };
  /* 太空里镜头自己慢慢浮，地上和空中的东西跟着反着动。照原型 bob */
  const sway = (T, t, still) => (T.kind === 'space' && !still ? Math.sin(t / 1.9) * .25 : 0);
  const push = (a, q, max) => { a.push(q); if (a.length > max) a.shift(); };
  const flat = (x, v, X, d, rad, y) => { const k = pxAt(v, d), e = EYE - (y || 0); return [v.w / 2 + X * k, v.hor + e * k, rad * k, rad * k * e / d]; };
  return {
    MAX, make,
    /* 扬尘那一小张先画好，不等脚落地 */
    ready(T, ...more) { more.concat(T.kind === 'space' ? [] : [T.g1 || T.lit]).forEach(soft); },
    /* 走了 ds 这么远；每 1.35 落一个脚印，左右脚各一边。原型是按镜头的左右分的，横着走也一样 */
    walked(q, dx, dd, ds) { walk += ds; if (walk < 1.35) return; walk = 0; push(foot, { X: q.X - .7 * side, s: q.s, t: 0 }, MAX.foot); side = -side; },
    puff(q, m, color, y) { for (let i = 0; i < m; i++) push(puff, { X: q.X + (r() - .5) * 1.5, s: q.s + (r() - .5), y: (y || 0) + .3, vx: (r() - .5) * 5, vy: 1.5 + r() * 2.4, vs: (r() - .5) * 4, t: 0, k: y ? .5 : 1, c: color }, MAX.puff); },
    ring(q, v) { push(ring, { X: q.X, s: q.s, t: 0, v: v == null ? 1 : v }, MAX.ring); },
    /* 贴地的一圈，0.6 秒扩开就没。照原型 ping()：内半径 .8、外半径 1，再乘 big */
    halo(q, big) { push(halo, { X: q.X, s: q.s, t: 0, big: big || 1 }, MAX.halo); },
    get live() { return foot.length + puff.length + ring.length + halo.length > 0; },
    step(dt, T) {
      for (let i = foot.length - 1; i >= 0; i--) { foot[i].t += dt; if (foot[i].t > T.life) foot.splice(i, 1); }
      for (let i = puff.length - 1; i >= 0; i--) { const u = puff[i]; u.t += dt; u.vy -= 7 * dt; u.X += u.vx * dt; u.s += u.vs * dt; u.y = Math.max(.2, u.y + u.vy * dt); if (u.t > .6) puff.splice(i, 1); }
      for (let i = ring.length - 1; i >= 0; i--) { ring[i].t += dt * .95; if (ring[i].t > 1) ring.splice(i, 1); }
      for (let i = halo.length - 1; i >= 0; i--) { halo[i].t += dt / .6; if (halo[i].t >= 1) halo.splice(i, 1); }
      n += dt;
    },
    clear() { foot.length = puff.length = ring.length = halo.length = 0; walk = 0; side = 1; },
    free() { this.clear(); Object.keys(spr).forEach(k => { spr[k].width = spr[k].height = 1; delete spr[k]; }); dust = star = drops = glint = null; },
    /* 影子。rx、rz 是地面长度；离正中远的跟着斜，照原型的透视。o：{y 离地多少, turn 0 就不跟着宠物转身} */
    shadow(x, v, q, d, rx, rz, T, a, o) {
      if (!(a > 0)) return; const im = soft(T.sh); if (T.duel) { const p = flat(x, v, q.X, d, 1), w = rx * p[2], h = rz * p[3]; x.globalAlpha = a; x.drawImage(im, p[0] - w, p[1] - h, w * 2, h * 2); x.globalAlpha = 1; return; }
      const y = o && o.y != null ? o.y : LIFT.pet, g = o && o.turn === 0 ? 0 : Math.atan2(-q.X, d), c = Math.cos(g), n = Math.sin(g), z = Math.min(rz, d * .6), m = d - .6 * z * z / d, k = pxAt(v, m), e = EYE - y, to = (X, D) => [k * X - q.X * k / m * D, -e * k / m * D], A = to(c * rx, n * rx), B = to(-n * rz, c * rz);
      x.save(); x.globalAlpha = a; x.transform(A[0], A[1], B[0], B[1], v.w / 2 + q.X * k, v.hor + e * k); x.drawImage(im, -1, -1, 2, 2); x.restore();
    },
    /* 星空：一颗一颗转，和原型一样一整圈一千五百颗。离得远的隐在雾里，只剩一点天色 */
    stars(x, v, t, a) {
      if (!star) { const q = rng(3); star = Array.from({ length: MAX.star }, () => { const z = q() * 2 - 1, g = q() * 6.2832, c = Math.sqrt(1 - z * z), b = .3 + Math.pow(q(), 3) * .9, w = q(); const r = 260 + q() * 160; return { x: Math.cos(g) * c, y: z, z: Math.sin(g) * c, b: Math.min(1, b * Math.max(.8 + w * .2, 1.1 - w * .25)), r, c: Math.floor(w * 3) }; }).filter(s => Math.abs(s.y) < .85); }
      const g = t / 90, cs = Math.cos(g), sn = Math.sin(g), f = focal(v.h), DIM = [93, 116, 255], C = [[201, 212, 255], [235, 230, 255], [255, 229, 235]]; star.forEach(s => { const z = -s.x * sn + s.z * cs; if (z > -.3) return; const X = v.w / 2 + (s.x * cs + s.z * sn) / -z * f, Y = v.hor - s.y / -z * f; if (X < -4 || X > v.w + 4 || Y < -4 || Y > v.h + 4) return; const w = 3.4 / s.r * v.h / 2 / -z, far = fog(-z * s.r), al = a * s.b * (1 - far), at = (c, k) => { if (k < .01) return; x.globalAlpha = k; x.drawImage(soft(c), X - w / 2, Y - w / 2, w, w); }; at(C[s.c], al); at(DIM, a * far * .043); }); x.globalAlpha = 1;
    },
    /* 贴在地上的：脚印、雪上的反光、雨圈、水纹 */
    low(x, v, T, t, cam, a, still, lamp) {
      const s0 = cam.s, up = sway(T, t, still); if (foot.length) { const space = T.kind === 'space'; foot.forEach(q => { const d = q.s - s0; if (d < 4) return; const z = clamp(1 - q.t / T.life, 0, 1) * (space ? 1 + q.t * 1.4 : 1), p = flat(x, v, q.X, d, (space ? .27 : .26) * z, LIFT.foot - up); if (p[2] < .3) return; x.beginPath(); x.ellipse(p[0], p[1], p[2], p[3], 0, 0, 6.2832); if (space) { x.moveTo(p[0] + p[2] * .889, p[1]); x.ellipse(p[0], p[1], p[2] * .889, p[3] * .889, 0, 0, 6.2832); x.fillStyle = rgba(T.acc, a * T.step); x.fill('evenodd'); } else { x.fillStyle = rgba(T.sh, a * T.step); x.fill(); } }); }
      halo.forEach(q => { const d = q.s - s0; if (d < 4) return; const z = (.6 + q.t * 1.5) * q.big, o = flat(x, v, q.X, d, z, LIFT.halo - up), i = flat(x, v, q.X, d, z * .8, LIFT.halo - up); x.beginPath(); x.ellipse(o[0], o[1], o[2], o[3], 0, 0, 6.2832); x.moveTo(i[0] + i[2], i[1]); x.ellipse(i[0], i[1], i[2], i[3], 0, 0, 6.2832); x.fillStyle = rgba(T.acc || T.ac, a * .9 * (1 - q.t)); x.fill('evenodd'); });
      if (T.kind === 'snow') { if (!glint) { glint = []; for (let i = 0; i < 126; i++) for (let j = 0; j < 126 && glint.length < MAX.glint; j++) if (H(i, j) > .9965) glint.push([(i + .5) / 7, (j + .5) / 7, H(i + 3, j + 3) * 40]); }
        const f = focal(v.h), d0 = dOfY(v, v.h); x.fillStyle = WHITE; for (let j = Math.floor((s0 + d0) / 18); j * 18 < s0 + 45; j++) glint.forEach(g => { const d = j * 18 + g[1] - s0; if (d < d0 || d > 45) return; const k = f / d, h = v.w / 2 / k, al = .5 * (.5 + .5 * Math.sin((still ? 0 : t) * 2 + g[2])) * (1 - step(10, 45, Math.hypot(d, EYE))) * a; if (al < .03) return; for (let X = g[0] - 36; X < h; X += 18) if (X > -h) { x.globalAlpha = Math.min(1, al * 1.8); x.fillRect(v.w / 2 + X * k, yOfD(v, d), k / 7, Math.max(.6, k / 7 * EYE / d)); } }); x.globalAlpha = 1; }
      if (T.rain) { if (!drops) { drops = []; const f = focal(v.h); [[.95, 0, 29], [1.7, 5, 25]].forEach(([s, o, far]) => { const d0 = dOfY(v, v.h); for (let d = far; d > d0; d -= 1 / s) { const h = v.w / 2 * d / f; for (let X = -h; X < h; X += 1 / s) { const ix = Math.floor(X * s + o), iy = Math.floor((-S0 - d) * s + o), g = H(ix + 3, iy + 3); drops.push([(ix + .5 - o) / s, S0 + (-(iy + .5 - o) / s - S0), s, g, ix, iy]); } } }); while (drops.length > MAX.rain) drops.splice(Math.floor(r() * drops.length), 1); }
        const bin = [[], [], [], [], []]; drops.forEach(q => { const w = (still ? 6 : t) * (.75 + q[3] * .5) + q[3] * 7, c = Math.floor(w), ph = w - c, al = T.rain * (1 - ph) * .36, i = Math.floor(al / .36 * 5); if (ph > .85) return; const jx = (H(q[4] + c % 97, q[5] + c % 97) - .5) * .5, js = (H(q[4] + 8 + c % 97, q[5] + 8 + c % 97) - .5) * .5, d = q[1] + js / q[2] - s0; if (d < 6) return; bin[Math.min(4, i)].push(flat(x, v, q[0] + jx / q[2], d, Math.max(.03, ph * .34) / q[2])); });
        const im = hoop(T.ink); bin.forEach((b, i) => { x.globalAlpha = a * (i + .7) / 5 * .5; b.forEach(p => { if (p[1] < v.hor + 50 && (p[1] - v.hor) / 50 < p[2] % 1) return; const w = p[2] * 1.15, h = Math.max(.6, p[3] * 1.15); x.drawImage(im, p[0] - w, p[1] - h, w * 2, h * 2); }); }); x.globalAlpha = 1; }
      ring.forEach(q => { const d = q.s - s0, R = q.t * 13, w = .25 + q.t * .9, c = T.kind === 'street' ? T.ac.map(k => k * .6 + 102) : T.kind === 'city' ? T.acc : T.ink || T.acc, amp = (T.kind === 'star' ? .18 : T.kind === 'street' ? .42 : .5) * q.v * (1 - q.t); if (T.kind === 'sheet' || T.kind === 'paper') return;
        const loop = rad => { for (let i = 0; i <= 44; i++) { const g = i / 44 * 6.2832, dd = Math.max(5, d + Math.sin(g) * rad), X = v.w / 2 + (q.X + Math.cos(g) * rad) * pxAt(v, dd), Y = yOfD(v, dd); if (i) x.lineTo(X, Y); else x.moveTo(X, Y); } x.closePath(); };
        /* 骰子脚下调过颜色的那一摊盖在圈上面：越靠近骰子圈越淡，照网页的先后 */
        const m = lamp && lamp.da ? melt(v, yOfD(v, d)) : 0, cd = m ? lamp.die.d + 1.6 : 0, ck = m ? pxAt(v, cd) : 0, tone = k => { const g = x.createRadialGradient(0, 0, 0, 0, 0, 2.4); for (let j = 0; j <= 10; j++) g.addColorStop(j / 10, rgba(c, a * amp * k * m * (1 - Math.min(1, Math.exp(-j * j * .0576) * 1.25) * lamp.da))); x.save(); x.translate(v.w / 2 + lamp.die.X * ck, yOfD(v, cd)); x.scale(3.3 * ck, 5.4 * ck * EYE / cd); x.fillStyle = g; x.fill('evenodd'); x.restore(); };
        for (let i = 6; i > 0; i--) { const e = i / 6 * 1.7; x.beginPath(); loop(R + w * e); if (R > w * e) loop(R - w * e); const now = Math.exp(-e * e), out = i === 6 ? 0 : Math.exp(-Math.pow((i + 1) / 6 * 1.7, 2)); if (m) { tone(now - out); continue; } x.fillStyle = rgba(c, a * amp * (now - out) * melt(v, yOfD(v, d))); x.fill('evenodd'); } });
    },
    /* 空中的：扬尘、雪、尘 */
    high(x, v, T, t, dt, cam, a, still) {
      const f = focal(v.h), cx = v.w / 2; puff.forEach(u => { const d = u.s - cam.s; if (d < 3) return; const k = f / d, w = (.8 + u.t * 2.6) * u.k * k; x.globalAlpha = a * clamp(.7 - u.t * 1.2, 0, 1); x.drawImage(soft(u.c || T.g1 || T.lit), cx + u.X * k - w / 2, v.hor + (EYE - u.y) * k - w / 2, w, w); });
      const D = T.dust, eye = EYE + sway(T, t, still); if (D) { if (!dust || dust.key !== T.key) { dust = Array.from({ length: Math.min(MAX.dust, D.n) }, () => [r() * 50 - 25, r() * 24, 6 + r() * 60, r() * 6.3]); dust.key = T.key; } const im = soft(D.color); dust.forEach(g => { if (!still) { g[1] += dt * D.fall; g[0] += Math.sin(t / 1.3 + g[3]) * dt * 1.1; if (g[1] < 0) g[1] += 24; if (g[1] > 24) g[1] -= 24; } const k = f / g[2], X = cx + g[0] * k, Y = v.hor + (eye - g[1]) * k, w = D.size * v.h / 2 / g[2]; if (X < -w || X > v.w + w || Y < -w || Y > v.h + w) return; x.globalAlpha = a * .8; x.drawImage(im, X - w / 2, Y - w / 2, w, w); }); }
      x.globalAlpha = 1;
    }
  };
}
module.exports = { createFx, MAX, fog, LIFT };
