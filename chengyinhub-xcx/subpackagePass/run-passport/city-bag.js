// 城市那本最后一个跨页。上页是背包里的东西：有图的印在小票上，没图的把名字印成一枚荧光签；一件都没有就放各站的车票，连图也没有就把这一路的章缩小、错开着盖满一面。
// 下页是最后一条线索的纸条、三颗骰子、结局那句话。没有的不出现，剩下的自己占满。每张纸都插在一个刻出来的口袋里
const { RAD, SANS, fat, mix, smooth, random } = require('./kit.js');
const { cast, lines, title } = require('./stardust-bag.js');
const { chop, setName, count } = require('./city-stop.js');
const { apart } = require('./sum-fit.js');
const { mask, shade } = require('./skins/passport.js');
const TONE = require('./skins/passport-cyber.js');

const FROM = 640, TILL = 2080, BIG = 900, MOST = 12, TAU = Math.PI * 2;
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
  x.fillStyle = TONE.slipText; x.font = `500 ${15.5 * lh / 23}px "CyWenKai",${SANS}`; x.textBaseline = 'middle'; x.textAlign = 'left'; text.forEach((t, i) => x.fillText(t, w * .06, 12 * lh / 23 + lh * (i + .5))); return c;
}
// 一件东西：有图的是一张小票，两头是撕纸的齿，图在上、名字在下；没图的是一枚荧光签，上头一个孔，名字占满
function tag(make, q, w, h, D, seed) {
  const [c, x, W, H] = px(make, w * D, h * D), r = random(seed), e = W * .07, R = W * .07, n = 11, z = W * .022, im = q.image, name = q.name || '';
  x.fillStyle = im ? TONE.ticket : TONE.ink; x.beginPath();
  if (im) { for (let i = 0; i <= n * 2; i += 1) x[i ? 'lineTo' : 'moveTo'](W * i / n / 2, i % 2 ? 0 : z); for (let i = n * 2; i >= 0; i -= 1) x.lineTo(W * i / n / 2, i % 2 ? H : H - z); } else { x.moveTo(W * .2, 0); x.lineTo(W * .8, 0); x.lineTo(W, W * .2); x.arcTo(W, H, 0, H, R); x.arcTo(0, H, 0, 0, R); x.lineTo(0, W * .2); }
  x.closePath(); x.fill();
  if (im) {
    const s = W - e * 2, ph = name ? s : H - e * 2 - z, k = Math.max(s / im.width, ph / im.height), a = s / k, b = ph / k; x.drawImage(im, (im.width - a) / 2, (im.height - b) / 2, a, b, e, e + z, s, ph);
    // 热敏纸的横纹
    x.globalAlpha = .10; x.fillStyle = TONE.ticket; for (let y = e + z; y < e + z + ph; y += Math.max(2, D * 1.2)) x.fillRect(e, y, s, Math.max(1, D * .5)); x.globalAlpha = 1;
  } else { x.globalCompositeOperation = 'destination-out'; x.beginPath(); x.arc(W / 2, W * .15, W * .06, 0, TAU); x.fill(); x.globalCompositeOperation = 'source-over'; x.strokeStyle = TONE.name; x.lineWidth = Math.max(1, W * .012); x.globalAlpha = .55; x.strokeRect(W * .06, W * .27, W * .88, H - W * .33); x.globalAlpha = 1; }
  if (name) { const top = im ? W - e + z * 1.2 : W * .27, room = im ? H - top - z * 1.6 : H - W * .33, { f, L } = setName(name, W * (im ? .92 : .80), room * (im ? 1 : .94), W * (im ? .2 : .36), im ? 2 : 5), y = top + room / 2; x.fillStyle = TONE.name; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `900 ${f}px ${fat}`; L.forEach((t, i) => x.fillText(t, W / 2, y + (i - (L.length - 1) / 2) * f * 1.16)); }
  const d = Math.max(1, D * .5); x.globalCompositeOperation = 'source-atop'; x.fillStyle = shade(.05); for (let i = 0; i < 70; i += 1) x.fillRect(r() * W, r() * H, d, d * (1 + r() * 5)); return c;
}
// 没拾到的：只在卡上刻一圈断开的浅印，不写名字
function empty(make, q, w, h, D) {
  const [c, x, W, H] = px(make, w * D, h * D), m = W * .05, r = W * .08; x.strokeStyle = TONE.ink; x.globalAlpha = .42; x.lineWidth = Math.max(1, W * .016); x.setLineDash([W * .06, W * .05]); x.beginPath(); x.moveTo(m + r, m); x.arcTo(W - m, m, W - m, H - m, r); x.arcTo(W - m, H - m, m, H - m, r); x.arcTo(m, H - m, m, m, r); x.arcTo(m, m, W - m, m, r); x.closePath(); x.stroke(); return c;
}
// 结局那句话：磨白的字，直接刻在卡上，左边一道荧光
function said(make, L, w, h, f, D) {
  const [c, x] = px(make, w * D, h * D), lh = h / L.length; x.scale(D, D); x.fillStyle = TONE.ink; x.fillRect(0, h * .06, Math.max(2, w * .008), h * .88); x.fillStyle = TONE.solid; x.textBaseline = 'middle'; x.textAlign = 'left'; x.font = `900 ${f}px ${fat}`; L.forEach((t, i) => x.fillText(t, w * .035, lh * (i + .5))); return c;
}
// 一段话在 w × h 里能排多大：最大 most、最小 least
function fitText(t, w, h, most, least, lead) { for (let f = most; ; f -= .5) { const L = lines(t, Math.max(4, Math.floor(w / f))); if (f <= least || (L.length * f * lead <= h && Math.max(...L.map(count)) * f <= w + 1)) return { f, L }; } }
// 点数：直接刻在卡上的一枚小印，荧光墨
function die(make, n, D, seed) {
  const [c, x] = px(make, D, D), r = random(seed), R = D * .43, P = Array.from({ length: 6 }, (_, i) => [D / 2 + R * Math.cos(i * Math.PI / 3 - Math.PI / 2), D / 2 + R * Math.sin(i * Math.PI / 3 - Math.PI / 2)]), Q = [0, 2, 4].map((i) => P[i].map((v) => D / 2 + (v - D / 2) * .6));
  const ln = (l, w, shut) => { x.lineWidth = D * w; x.beginPath(); l.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](p[0], p[1])); if (shut) x.closePath(); x.stroke(); };
  x.strokeStyle = x.fillStyle = TONE.ink; x.lineJoin = 'round'; ln(P, .050, 1); ln(Q, .030, 1); Q.forEach((q, i) => [2 * i, (2 * i + 1) % 6, (2 * i + 5) % 6].forEach((j) => ln([q, P[j]], .024)));
  x.globalCompositeOperation = 'destination-out'; x.beginPath(); x.arc(D / 2, D * .53, D * .22, 0, TAU); x.fill(); x.globalCompositeOperation = 'source-over';
  x.font = `800 ${D * .36}px "DIN Condensed","DIN Alternate",${fat}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(n), D / 2, D * .545);
  const q = x.getImageData(0, 0, c.width, c.height), a = noise(r, 64), b = noise(r, 128), k = 160 / D;
  for (let i = 0; i < c.width * c.height; i += 1) { const u = i % c.width * k, v = (i / c.width | 0) * k; q.data[i * 4 + 3] *= (.68 + a(u / 26, v / 26) * .4) * (1 - smooth(.72, .84, b(u * .55, v * .55))); }
  x.putImageData(q, 0, 0); x.fillText(String(n), D / 2, D * .545); return c; // 磨花的是边，数字再写一遍，看得全
}

/* ---------- 摆 ---------- */
// 收的和给的同 stardust-bag.js 的 layout；z 是离卡多高，0 是直接刻在卡上
function layout({ trip, stops, clues = [], items = [], walk = [], said: end = '' }, { W: w, H: h }, seed) {
  const r = random(seed + 41), pad = Math.round(w * .045), W = w - pad * 2, H = h - pad * 2, gap = 9, list = [], beats = [], all = items.filter((e) => e && (e.image || e.name || e.missed)).slice(0, MOST), found = (trip.items && trip.items.length > MOST ? trip.items : all).filter((e) => !e.missed).length, has = all.length ? [] : stops.filter((s) => s.image), n = has.length, walked = trip.done || n;
  const put = (id, name, up, a, b, x, y, rot, at, z, paint) => list.push({ id, name, up, w: a, h: b, x, y, rot, at, z, paint });
  if (walked && !all.length) beats.push([FROM, walked, Math.min(110, 620 / walked), (i) => `${i} ${n ? '张车票' : '枚章'}${trip.km ? `\u2002${(trip.km * i / walked).toFixed(1)} 公里` : ''}`]);
  const dt = Math.min(110, 620 / (all.length || n || 1));
  if (all.length) { // 上页：东西排成几格，几件都占满
    const m = all.length, k = 1.36, gap_ = m > 6 ? 6 : 10; let best = null;
    for (let c = 1; c <= m; c += 1) { const q = Math.ceil(m / c), a = Math.min((W - gap_ * (c - 1)) / c, (H - gap_ * (q - 1)) / q / k); if (!best || a > best.a + .5) best = { a, c, q }; }
    const { a, c, q } = best, gy = q > 1 ? Math.min(16, (H - q * a * k) / (q - 1)) : 0, y0 = pad + (H - q * a * k - (q - 1) * gy) / 2;
    if (found) beats.push([FROM, found, dt * m / found, (i) => `${i} 件道具`]);
    all.forEach((e, i) => { const row = Math.floor(i / c), here = Math.min(c, m - row * c), gx = here > 1 ? Math.min(20, (W - here * a) / (here - 1)) : 0, x0 = pad + (W - here * a - (here - 1) * gx) / 2; put(`item-${i}`, e.missed ? '' : e.name || '道具', true, a, a * k, x0 + (i % c) * (a + gx), y0 + row * (a * k + gy), (r() - .5) * (m > 6 ? 2 : 4), FROM + i * dt, e.missed ? 0 : m > 6 ? 1.6 : 3, (make, D) => (e.missed ? empty : tag)(make, e, a, a * k, D, hash((e.id || e.name || i) + seed))); });
  } else if (!n) { // 这一路的章，一行行错开
    const L = (walk.length ? walk : [{ name: trip.from || trip.route || '' }]).slice(0, 18), m = L.length, q = m < 4 ? 1 : m < 11 ? 2 : 3, c = Math.ceil(m / q), d = Math.min(H * (q === 1 ? 1 : q === 2 ? .56 : .40), W / (c * .94 + (q > 1 ? .5 : .06)));
    L.forEach((s, i) => { const row = Math.floor(i / c), here = Math.min(c, m - row * c), full = q > 1 && m % c === 0, sx = c > 1 ? Math.min(d * 1.5, (W - d * (full ? 1.36 : 1)) / (c - 1)) : 0, x = pad + W / 2 + (i % c - (here - 1) / 2) * sx + (full ? (row % 2 ? .18 : -.18) * d : 0), y = pad + d / 2 + (q > 1 ? row * (H - d) / (q - 1) : (H - d) / 2 + (i % 2 ? .06 : -.06) * (H - d)); put(`stop-${i}`, s.name || trip.route, true, d, d, x - d / 2, y - d / 2, (r() - .5) * 26, FROM + i * Math.min(110, 620 / m), 0, (make, D, full, rest = async () => {}) => chop(s, Math.round(d * D), { make, rest, date: trip.date, seed: seed + i * 7 })); });
  }
  else if (n) { // 上页：最后一站放大压住右边，其余排成一格格，跟它同一条底边
    const big = n > 2, rest = big ? n - 1 : n, bw = big ? Math.min(H / 1.2, W * (n > 6 ? .36 : .44)) : 0, Lw = W - (big ? bw + gap * 1.8 : 0); let best = null;
    for (let c = 1; c <= rest; c += 1) { const q = Math.ceil(rest / c), a = Math.min((Lw - gap * (c - 1)) / c, (H - gap * (q - 1)) / q / 1.2, W * .3); if (!best || a > best.a) best = { a, c, q }; }
    const { a, c, q } = best, bh = bw * 1.2, bot = pad + H - Math.max(0, (H - Math.max(bh, q * a * 1.2 + (q - 1) * gap)) / 2), gx = c > 1 ? Math.min(gap * 1.6, (Lw - c * a) / (c - 1)) : 0, wide = c * a + (c - 1) * gx, x0 = pad + (big ? Math.max(0, W - wide - bw - gap * 1.8) / 2 : (W - wide) / 2);
    const one = (i, ...at) => put(`stop-${i}`, has[i].name || trip.route, true, ...at, (make, D, full) => ticket(make, has[i], i, at[0], D, seed, full));
    for (let i = 0; i < rest; i += 1) { const up = q - 1 - Math.floor(i / c); one(i, a, a * 1.2, x0 + (i % c) * (a + gx), bot - (up + 1) * a * 1.2 - up * gap, (r() - .5) * 3.4, FROM + i * dt, 1.6); }
    if (big) one(rest, bw, bh, x0 + wide + gap * 1.8, bot - bh, 1.4, FROM + rest * dt, 5);
  }
  // 下页：上半条是纸条和点数，下半条是那句话；缺一样，别的就排开占满
  const { dice } = trip, clue = clues[clues.length - 1], groups = (clue ? 1 : 0) + (dice.length ? 1 : 0) + (end ? 1 : 0); let at = FROM + Math.max((all.length || n) * dt, Math.min(110 * walked, 620)) + 130; const step = groups ? Math.max(150, (TILL - at) / groups) : 0, top = clue || dice.length ? 1 : 0;
  const beat = (m, unit) => { if (unit) beats.push([at, m, Math.min(90, step / 2 / m), (i) => `${i} ${unit}`]); const s = at; at += step; return s; }, long = count(end) > 24, bh = end ? (top ? H * (long ? .47 : .36) : H) : 0, th = H - bh - (end && top ? gap : 0);
  if (clue) {
    const s = beat(clues.length, '条线索'), cw = dice.length ? W * .60 : W * .96, { f, L } = fitText(clue, cw * .88, th * .84, Math.min(th * .22, w * (dice.length ? .052 : .066)), w * .028, 1.42), lh = f * 23 / 15.5, ch = Math.min(th, L.length * lh + 24 * lh / 23);
    put('clue', clue, false, cw, ch, pad + (dice.length ? 0 : (W - cw) / 2), pad + (th - ch) / 2, -1.2, s, 2.2, (make, D) => slip(make, L, cw, ch, D, seed + 9, lh));
  }
  if (dice.length) {
    const s = beat(dice.length, '颗骰子'), X0 = clue ? pad + W * .63 : pad, room = clue ? W * .37 : W, { z, at: spot } = apart(dice.length, room, th * .96); // 转多少都碰不到
    dice.forEach((d, i) => { const cx = X0 + room / 2 + spot[i][0], cy = pad + th / 2 + spot[i][1]; put(`die-${i}`, `掷出 ${d.n}`, false, z, z, cx - z / 2, cy - z / 2, (r() - .5) * 22, s + i * 80, 0, (make, D) => die(make, d.n, Math.round(z * D), seed + i)); });
  }
  if (end) { const s = beat(1, ''), { f, L } = fitText(end, W * .955, bh * .96, w * (top ? .070 : .092), w * .030, 1.36), eh = L.length * f * 1.36; put('said', end, false, W, eh, pad, top ? h - pad - (bh + eh) / 2 : pad + (H - eh) / 2, 0, s, 0, (make, D) => said(make, L, W, eh, f, D)); }
  if (!groups) put('trip', trip.route || trip.date, false, W, H * .5, pad, pad + H * .25, 0, at, 0, (make, D) => { const { f, L } = fitText(trip.route || trip.date || trip.serial || '', W * .95, H * .5, w * .11, w * .04, 1.3); return said(make, L, W, H * .5, f, D); });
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
// 画出来，连同刻着口袋的那张底。blank 是只有网的空白页，先画好的。给 {things: [{of, up, at, c, w, h, x, y 正中, r}], sheet}
async function fill(list, make, { Z, D, k, blank, rest }) {
  const { W, H } = Z, sheet = make(Math.round(W * k), Math.round(H * 2 * k)), x = sheet.getContext('2d'), things = [], d3 = Math.min(D, 3);
  x.drawImage(blank, 0, 0); x.setTransform(k, 0, 0, k, 0, H * k); x.globalCompositeOperation = 'lighter'; x.lineCap = x.lineJoin = 'round'; x.strokeStyle = mask.blue; await rest();
  for (const q of list) {
    const raw = await q.paint(make, d3, q.w > 118, rest), { c, pad } = q.z ? cast(make, raw, d3, q.z) : { c: raw, pad: 0 };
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
const large = async (q, make) => ({ canvas: await q.paint(make, Math.min(BIG / q.w, BIG / q.h), true), w: q.w, h: q.h });

module.exports = { layout, fill, large, FROM, TILL };
