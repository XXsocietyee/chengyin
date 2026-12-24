// 城市那本第二个跨页：每站一张车票，点数刻在卡上，线索是一张热敏纸条，道具印成网点小票；每样都插在一个刻出来的口袋里。
// 从网页 tally.js、badge.js 的 KEEPS（城市那一支）、book-cyber.js 的 bag 搬来。没有的不出现，剩下的自己占满
const { RAD, SANS, fat, clamp, mix, smooth, random } = require('./kit.js');
const { mesh } = require('./city-paint.js');
const { cast, lines, title } = require('./stardust-bag.js');
const { mask } = require('../../skins/passport.js');
const TONE = require('../../skins/passport-cyber.js');

const FROM = 640, TILL = 2080, BIG = 900, TAU = Math.PI * 2;
const px = (make, w, h) => { const c = make(Math.round(w), Math.round(h)); return [c, c.getContext('2d'), c.width, c.height]; };
const noise = (r, m) => { const g = Float32Array.from({ length: m * m }, r); return (x, y) => { const X = Math.floor(x), Y = Math.floor(y), f = smooth(0, 1, x - X), e = smooth(0, 1, y - Y), q = (i, j) => g[((j % m + m) % m) * m + (i % m + m) % m]; return mix(mix(q(X, Y), q(X + 1, Y), f), mix(q(X, Y + 1), q(X + 1, Y + 1), f), e); }; };
const hash = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };

// 纸的外形：四边各走一条略弯的线，rag 是撕得多毛
function shape(make, n, r, w, h, rag) {
  const [c, x] = px(make, n, n), P = [], nz = noise(r, 64), a = (n - w) / 2, b = (n - h) / 2;
  const side = (ax, ay, bx, by, k) => { const m = Math.round(n / 3), dx = by - ay, dy = -(bx - ax), l = Math.hypot(dx, dy); for (let i = 0; i < m; i += 1) { const u = i / m, d = ((nz(u * 5, k * 7) - .5) * .02 + (nz(u * 46, k * 7 + 3) - .5) * .016 * rag + (nz(u * 150, k * 7 + 5) - .5) * .008 * rag) * n; P.push([ax + (bx - ax) * u + dx / l * d, ay + (by - ay) * u + dy / l * d]); } };
  side(a, b, a + w, b, 1); side(a + w, b, a + w, b + h, 2); side(a + w, b + h, a, b + h, 3); side(a, b + h, a, b, 4);
  x.beginPath(); P.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](p[0], p[1])); x.closePath(); x.fillStyle = TONE.solid; x.fill(); return [c, x, x.getImageData(0, 0, n, n)];
}
// 一站的车票：小的只有图和两边的半圆；大的才写站名和第几站
function ticket(make, s, i, w, D, seed, full) {
  const [c, x, W, H] = px(make, w * D, w * 1.2 * D), r = random(seed + i * 31), e = W * .1, ph = H - e * 2 - (full ? H * .13 : 0), R = W * .05, m = s.image;
  x.fillStyle = TONE.ticket; x.beginPath(); x.moveTo(R, 0); x.arcTo(W, 0, W, H, R); x.arcTo(W, H, 0, H, R); x.arcTo(0, H, 0, 0, R); x.arcTo(0, 0, W, 0, R); x.closePath(); x.fill();
  x.globalCompositeOperation = 'destination-out'; [0, W].forEach((a) => { x.beginPath(); x.arc(a, H * .74, W * .055, 0, 7); x.fill(); }); x.globalCompositeOperation = 'source-atop';
  const k = Math.max((W - 2 * e) / m.width, ph / m.height), a = (W - 2 * e) / k, b = ph / k; x.drawImage(m, (m.width - a) / 2, (m.height - b) / 2, a, b, e, e, W - 2 * e, ph); x.fillStyle = TONE.print; x.fillRect(e, e, W - 2 * e, ph);
  const d = x.getImageData(0, 0, W, H), f = noise(r, 128); for (let q = 0; q < W * H; q += 1) { const u = q % W, y = q / W | 0, v = (f(u * .8, y * .11) + f(u * .13, y * .8) - 1) * 15 + (r() - .5) * 7; d.data[q * 4] += v; d.data[q * 4 + 1] += v; d.data[q * 4 + 2] += v; } x.putImageData(d, 0, 0);
  if (full && s.name) { // 没有站名的是拿照片顶上的，不知道是第几站，就不写
    const y = H - e - H * .058, z = H * .062, no = String(i + 1), font = (q) => `700 ${q}px ${SANS}`; x.fillStyle = TONE.name; x.textBaseline = 'middle'; x.font = font(z); x.textAlign = 'right'; x.fillText(no, W - e, y);
    const max = W - 2 * e - x.measureText(no).width - z * .6; x.textAlign = 'left'; const tw = x.measureText(s.name).width; if (tw > max) x.font = font(z * max / tw); x.fillText(s.name, e, y);
  }
  return c;
}
// 线索：一张热敏纸条，字写在上面
function slip(make, text, w, h, D, seed, lh) {
  const n = Math.round(Math.max(w, h) * D), r = random(seed), [tmp, y, o] = shape(make, n, r, w * D - 4, h * D - 4, .15), d = o.data, f = noise(r, 128), g = noise(r, 64), k = 2.4 / D;
  for (let j = 0; j < n; j += 1) for (let i = 0; i < n; i += 1) { const q = (j * n + i) * 4; if (!d[q + 3]) continue; const u = i * k, v = j * k, m = .94 + f(u * .9, v * .12) * .05 + f(u * .15, v * .8 + 9) * .05 - smooth(.6, 1, g(u / 80, v / 80)) * .06; d[q] = TONE.slip[0] * m; d[q + 1] = TONE.slip[1] * m; d[q + 2] = TONE.slip[2] * m * (.98 + g(u / 50, v / 50) * .03); }
  y.putImageData(o, 0, 0); const [c, x] = px(make, w * D, h * D); x.drawImage(tmp, -(n - c.width) / 2, -(n - c.height) / 2); tmp.width = tmp.height = 1; x.scale(c.width / w, c.width / w);
  x.fillStyle = TONE.slipText; x.font = `500 ${15.5 * lh / 23}px "CyWenKai",${SANS}`; x.textBaseline = 'middle'; x.textAlign = 'left'; text.forEach((t, i) => x.fillText(t, 15, 12 * lh / 23 + lh * (i + .5))); return c;
}
// 道具：热敏打印机印的网点，上下两头是撕纸的齿
function print(make, im, n, seed) {
  const r = random(seed), [c, x, out] = shape(make, n, r, n * .7, n * .95, 0), D = out.data, [q, y] = px(make, n, n), z = n * .64, N = n * n, L = new Float32Array(N), A = new Float32Array(N); let lo = 1, hi = 0;
  y.drawImage(im, (n - z) / 2, (n - z) / 2, z, z); const S = y.getImageData(0, 0, n, n).data; q.width = q.height = 1;
  for (let i = 0; i < N; i += 1) { A[i] = S[i * 4 + 3] / 255; L[i] = (S[i * 4] * .3 + S[i * 4 + 1] * .59 + S[i * 4 + 2] * .11) / 255; if (A[i] > .9) { lo = Math.min(lo, L[i]); hi = Math.max(hi, L[i]); } }
  for (let i = 0; i < N; i += 1) L[i] = A[i] > .01 ? clamp((L[i] - lo) / (hi - lo + .01)) : 0;
  const e = Math.max(1, Math.round(n / 220)), edge = (i) => clamp(Math.hypot(L[i + e] * A[i + e] - L[i - e] * A[i - e], L[i + e * n] * A[i + e * n] - L[i - e * n] * A[i - e * n]) * 1.5 + Math.hypot(A[i + e] - A[i - e], A[i + e * n] - A[i - e * n]) * .9);
  const f1 = noise(r, 64), f2 = noise(r, 128), k = 512 / n, B = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5], s = Math.max(1, Math.round(n / 170));
  for (let j = 0; j < n; j += 1) for (let i = 0; i < n; i += 1) {
    const o = (j * n + i) * 4; if (!D[o + 3]) continue; const zz = Math.abs(((i / n * 34) % 1) - .5) * .016 * n; if (j < n * .025 + zz || j > n * .975 - zz) { D[o + 3] = 0; continue; }
    const u = i * k, v = j * k, fib = f2(u * .9, v * .13) * .5 + f2(u * .16, v * .8 + 40) * .5, inn = i > 9 && j > 9 && i < n - 9 && j < n - 9, ii = Math.min(N - 1, (Math.floor(j / s) * s) * n + Math.floor(i / s) * s);
    const bi = B[(Math.floor(j / s) % 4) * 4 + Math.floor(i / s) % 4] / 16 + .03, t = A[ii] > .4 ? 1 - (.1 + L[ii] * .92) : 0, on = t > bi || (inn && edge(ii) > .5), fd = .84 + .16 * f1(3, v / 9) - .22 * smooth(.62, .9, f1(9, i / n * 14));
    for (let l = 0; l < 3; l += 1) D[o + l] = mix(TONE.paper[l], TONE.dot[l], on ? fd : 0) * (.98 + fib * .03);
  }
  x.putImageData(out, 0, 0); return c;
}
// 点数：直接刻在卡上的一枚小印，荧光墨
function die(make, n, D, seed) {
  const [c, x] = px(make, D, D), r = random(seed), R = D * .43, P = Array.from({ length: 6 }, (_, i) => [D / 2 + R * Math.cos(i * Math.PI / 3 - Math.PI / 2), D / 2 + R * Math.sin(i * Math.PI / 3 - Math.PI / 2)]), Q = [0, 2, 4].map((i) => P[i].map((v) => D / 2 + (v - D / 2) * .6));
  const ln = (l, w, shut) => { x.lineWidth = D * w; x.beginPath(); l.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](p[0], p[1])); if (shut) x.closePath(); x.stroke(); };
  x.strokeStyle = x.fillStyle = TONE.ink; x.lineJoin = 'round'; ln(P, .036, 1); ln(Q, .022, 1); Q.forEach((q, i) => [2 * i, (2 * i + 1) % 6, (2 * i + 5) % 6].forEach((j) => ln([q, P[j]], .016)));
  x.globalCompositeOperation = 'destination-out'; x.beginPath(); x.arc(D / 2, D * .53, D * .22, 0, TAU); x.fill(); x.globalCompositeOperation = 'source-over';
  x.font = `800 ${D * .36}px "DIN Condensed","DIN Alternate",${fat}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(n), D / 2, D * .545);
  const q = x.getImageData(0, 0, c.width, c.height), a = noise(r, 64), b = noise(r, 128), k = 160 / D;
  for (let i = 0; i < c.width * c.height; i += 1) { const u = i % c.width * k, v = (i / c.width | 0) * k; q.data[i * 4 + 3] *= (.68 + a(u / 26, v / 26) * .4) * (1 - smooth(.72, .84, b(u * .55, v * .55))); }
  x.putImageData(q, 0, 0); return c;
}

/* ---------- 摆 ---------- */
// 收的和给的同 stardust-bag.js 的 layout；z 是离卡多高，0 是直接刻在卡上
function layout({ trip, stops, clues = [], items = [] }, { W: w, H: h }, seed) {
  const r = random(seed + 41), pad = Math.round(w * .055), W = w - pad * 2, H = h - pad * 2, gap = 9, list = [], beats = [], has = stops.filter((s) => s.image), n = has.length, walked = trip.done || n;
  const put = (id, name, up, a, b, x, y, rot, at, z, paint) => list.push({ id, name, up, w: a, h: b, x, y, rot, at, z, paint });
  if (walked) beats.push([FROM, walked, Math.min(110, 620 / walked), (i) => `${i} 张车票${trip.km ? `\u2002${(trip.km * i / walked).toFixed(1)} 公里` : ''}`]);
  const dt = Math.min(110, 620 / (n || 1));
  if (n) { // 上页：最后一站放大压住右边，其余排成一格格，跟它同一条底边
    const big = n > 2, rest = big ? n - 1 : n, bw = big ? Math.min(H / 1.2, W * (n > 6 ? .36 : .44)) : 0, Lw = W - (big ? bw + gap * 1.8 : 0); let best = null;
    for (let c = 1; c <= rest; c += 1) { const q = Math.ceil(rest / c), a = Math.min((Lw - gap * (c - 1)) / c, (H - gap * (q - 1)) / q / 1.2, W * .3); if (!best || a > best.a) best = { a, c, q }; }
    const { a, c, q } = best, bh = bw * 1.2, bot = pad + H - Math.max(0, (H - Math.max(bh, q * a * 1.2 + (q - 1) * gap)) / 2), gx = c > 1 ? Math.min(gap * 1.6, (Lw - c * a) / (c - 1)) : 0, wide = c * a + (c - 1) * gx, x0 = pad + (big ? Math.max(0, W - wide - bw - gap * 1.8) / 2 : (W - wide) / 2);
    const one = (i, ...at) => put(`stop-${i}`, has[i].name || trip.route, true, ...at, (make, D, full) => ticket(make, has[i], i, at[0], D, seed, full));
    for (let i = 0; i < rest; i += 1) { const up = q - 1 - Math.floor(i / c); one(i, a, a * 1.2, x0 + (i % c) * (a + gx), bot - (up + 1) * a * 1.2 - up * gap, (r() - .5) * 3.4, FROM + i * dt, 1.6); }
    if (big) one(rest, bw, bh, x0 + wide + gap * 1.8, bot - bh, 1.4, FROM + rest * dt, 5);
  }
  // 下页：最大的那件是主角，纸条和点数在它上面
  const { dice } = trip, clue = clues[clues.length - 1], its = items.filter((e) => e.image).slice(0, 4), groups = (its.length ? 1 : 0) + (clue ? 1 : 0) + (dice.length ? 1 : 0); let at = FROM + Math.max(n * dt, Math.min(110 * walked, 620)) + 130; const step = groups ? Math.max(150, (TILL - at) / groups) : 0, base = h - pad, low = clue || dice.length ? H * .64 : H;
  const beat = (m, unit) => { beats.push([at, m, Math.min(90, step / 2 / m), (i) => `${i} ${unit}`]); const s = at; at += step; return s; };
  if (clue) { const s = beat(clues.length, '条线索'), cw = dice.length ? W * .62 : W * .8, lh = Math.min(23, H * .1), fs = 15.5 * lh / 23, L = lines(clue, Math.floor((cw - 30) / fs)).slice(0, 3), ch = L.length * lh + 24 * lh / 23; put('clue', clue, false, cw, ch, pad, pad, -1.5, s, 2.2, (make, D) => slip(make, L, cw, ch, D, seed + 9, lh)); }
  if (its.length) {
    const k = [1, .78, .68, .6], tot = its.reduce((s, _, i) => s + k[i], 0), sz = Math.min(low, (W + 4 * (its.length - 1)) / tot), s = beat(its.length, '件道具'); let x = pad + Math.max(0, W - sz * tot + 4 * (its.length - 1)) / 2;
    its.forEach((e, i) => { const z = sz * k[i]; put(`item-${i}`, e.name || '道具', false, z, z, x, base - z * .95, (i % 2 ? 1 : -1) * (1 + r() * 2), s + i * 80, i ? 2 : 4, (make, D) => print(make, e.image, Math.round(z * D), hash((e.id || e.name || i) + seed))); x += z - 4; });
  }
  if (dice.length) { const s = beat(dice.length, '颗骰子'), m = dice.length, z = Math.min(54, W * .34 / (m > 1 ? 1.7 : 1)), X = clue ? pad + W * .66 : pad + W / 2 - z * m * .45; dice.forEach((d, i) => put(`die-${i}`, `掷出 ${d.n}`, false, z, z, X + (i % 2 ? z * .82 : 0) + (clue ? 0 : i * z * .5), pad - 2 + i * z * .44, (r() - .5) * 26, s + i * 80, 0, (make, D) => die(make, d.n, Math.round(z * D), seed + i))); }
  const last = Math.max(0, ...list.map((q) => q.at)), sq = last > TILL - 230 ? (TILL - 230 - FROM) / (last - FROM) : 1; // 太多就挤一挤，都在结束前落完
  if (sq < 1) { list.forEach((q) => { q.at = FROM + (q.at - FROM) * sq; }); beats.forEach((b) => { b[0] = FROM + (b[0] - FROM) * sq; b[2] *= sq; }); }
  return { list, title: title(beats, TILL) };
}

// 东西真正占多大：不算影子，口袋才合身。[左, 上, 右, 下]
function solid(make, c, pad, w, h) {
  const n = 48, [o, x] = px(make, n, n), P = pad, W = w + P * 2, H = h + P * 2; x.drawImage(c, 0, 0, n, n); const d = x.getImageData(0, 0, n, n).data; let l = n, t = n, r = 0, b = 0;
  for (let j = 0; j < n; j += 1) for (let i = 0; i < n; i += 1) if (d[(j * n + i) * 4 + 3] > 200) { l = Math.min(l, i); r = Math.max(r, i + 1); t = Math.min(t, j); b = Math.max(b, j + 1); }
  o.width = o.height = 1; return r > l ? [l * W / n - P, t * H / n - P, r * W / n - P, b * H / n - P] : [0, 0, w, h];
}
// 画出来，连同刻着口袋的那张底。给 {things: [{of, up, at, c, w, h, x, y 正中, r}], sheet}
async function fill(list, make, { Z, D, k, seed, rest }) {
  const { W, H } = Z, sheet = make(Math.round(W * k), Math.round(H * 2 * k)), x = sheet.getContext('2d'), things = [], d3 = Math.min(D, 3);
  x.fillStyle = mask.none; x.fillRect(0, 0, sheet.width, sheet.height); x.setTransform(k, 0, 0, k, 0, H * k); x.globalCompositeOperation = 'lighter'; x.lineCap = x.lineJoin = 'round'; mesh(x, W, H, D, random(seed + 7)); x.strokeStyle = mask.blue; await rest();
  for (const q of list) {
    const raw = q.paint(make, d3, q.w > 118), { c, pad } = q.z ? cast(make, raw, d3, q.z) : { c: raw, pad: 0 };
    things.push({ of: q.id, up: q.up, at: q.at, c, w: q.w + pad * 2, h: q.h + pad * 2, x: q.x + q.w / 2, y: q.y + q.h / 2, r: q.rot * RAD });
    if (q.z) {
      const [l, t, r, b] = solid(make, c, pad, q.w, q.h), m = 3.6, a = q.x + l - m, y = (q.up ? q.y - H : q.y) + t - m, w = r - l + m * 2, h = b - t + m * 2, R = 4, n = Math.min(9, w * .16), X = a + w / 2;
      x.lineWidth = Math.max(1 / D, .5); x.globalAlpha = .42; x.beginPath(); x.moveTo(a, y); x.lineTo(a, y + h - R); x.quadraticCurveTo(a, y + h, a + R, y + h); x.lineTo(a + w - R, y + h); x.quadraticCurveTo(a + w, y + h, a + w, y + h - R); x.lineTo(a + w, y); x.stroke();
      // 口子：亮一点，正中一个拇指槽
      x.globalAlpha = .95; x.lineWidth = Math.max(1.4 / D, .7); x.beginPath(); x.moveTo(a, y); x.lineTo(X - n, y); x.quadraticCurveTo(X - n * .8, y + n * .7, X, y + n * .7); x.quadraticCurveTo(X + n * .8, y + n * .7, X + n, y); x.lineTo(a + w, y); x.stroke();
    }
    await rest();
  }
  return { things, sheet };
}
const large = (q, make) => ({ canvas: q.paint(make, Math.min(BIG / q.w, BIG / q.h), true), w: q.w, h: q.h });

module.exports = { layout, fill, large, FROM, TILL };
