// 一面纸画什么：平纸、图、字、章。画不出 WebGL 的手机看的就是它。
// paint(ctx, {w, h}, face, seal, photos, dice)：按页面像素画，外面已经按屏幕倍数放大过。seal 是印好的那张画布，photos 最多两张玩家拍的，dice 是骰子的料（share.js 的 stuff）。
const SANS = '"CyHei","PingFang SC","Noto Sans SC",sans-serif';
const TONE = require('./skins/passport.js');
const mini = require('./lib/core/die-mini.js');
const { paintTail } = require('./tail.js');
const { SEAL, random, seedOf, nth, FACT } = require('./kit.js');
const L = 0.045, FULL = 0.91, SMALL = 0.028; // 都是页宽的倍数：左边留多少、一行多长、最小的字

// 放不下就缩小，不折行
function line(ctx, s, x, y, size, max, weight) {
  if (!s) return;
  const font = (n) => `${weight} ${n}px ${SANS}`;
  ctx.font = font(size);
  const w = ctx.measureText(s).width;
  if (w > max) ctx.font = font(size * max / w);
  ctx.fillText(s, x, y);
}

// 一张照片：铺满那一格，多的裁掉
function shot(ctx, im, x, y, w, h) {
  const k = Math.max(w / im.width, h / im.height), a = w / k, b = h / k;
  ctx.drawImage(im, (im.width - a) / 2, (im.height - b) / 2, a, b, x, y, w, h);
}


// 折行：一行最多 n 个字，几行差不多长；附近有标点就断在标点后面，标点不放行首
const STOP = /[。！？，、；：」』”…]/;
function rows(s, n) {
  const a = [...s], out = []; let i = 0;
  while (i < a.length) {
    const left = a.length - i, m = Math.ceil(left / Math.ceil(left / n)); let e = Math.min(a.length, i + m);
    if (e < a.length) { for (let k = Math.min(a.length, i + n); k > i + n * 0.6; k -= 1) if (STOP.test(a[k - 1]) && !STOP.test(a[k] || '')) { e = k; break; } while (e > i + 1 && STOP.test(a[e])) e -= 1; }
    out.push(a.slice(i, e).join('')); i = e;
  }
  return out;
}
// 一段字放进一格：能多大就多大，折行，不小于 least。mid 居中
function block(ctx, s, b, least, most, weight, mid) {
  if (!s) return 0;
  let f = most; const n = () => Math.max(1, Math.floor(b.w / f / 1.02)), one = b.w / [...s].length / 1.02;
  if (one >= Math.max(least, most * 0.55) && [...s].length <= 8) f = Math.min(f, one); // 地名、东西名：缩一点能放一行就不拆
  while (f > least && rows(s, n()).length * f * 1.35 > b.h) f -= 0.5;
  const list = rows(s, n());
  if (b.fit) f = Math.min(f, b.h / list.length / 1.35);
  const y0 = b.y + (mid ? (b.h - list.length * f * 1.35) / 2 : 0);
  ctx.textAlign = mid ? 'center' : 'left';
  list.forEach((r, i) => line(ctx, r, b.x + (mid ? b.w / 2 : 0), y0 + (i + 0.5) * f * 1.35, f, b.w, weight));
  ctx.textAlign = 'left';
  return list.length * f * 1.35;
}
const ring = (ctx, x, y, r, width) => { ctx.lineWidth = width; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke(); };
// 一站的章：两道圈，歪一点。旁边写了站名的，里头是时刻、日期、路线名；自己站着的（small）才写站名
function mark(ctx, s, trip, x, y, r, small) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(-0.16); ctx.globalAlpha = 0.8; ctx.strokeStyle = ctx.fillStyle = TONE.text;
  ring(ctx, 0, 0, r, r * 0.07); ring(ctx, 0, 0, r * 0.86, r * 0.025);
  const date = trip.date.slice(5);
  if (small) block(ctx, s.name || trip.route, { x: -r * 0.66, y: -r * 0.55, w: r * 1.32, h: r * 0.8 }, r * 0.17, r * 0.36, 800, true);
  else { ctx.textAlign = 'center'; line(ctx, s.time || date, 0, -r * 0.12, r * 0.5, r * 1.4, 800); if (!s.time) { line(ctx, trip.route, 0, r * 0.4, r * 0.24, r * 1.2, 600); ctx.restore(); return; } }
  ctx.textAlign = 'center'; line(ctx, date, 0, r * 0.45, r * 0.28, r * 1.2, 600);
  ctx.restore();
}
// 没有图的地方：拿站名和第几站算一片花纹，当中是第几站的大数字。每一站都不一样
function frame(ctx, s, b, w, trip) {
  if (s.image) { shot(ctx, s.image, b.x, b.y, b.w, b.h); return; }
  const n = trip.stops.findIndex((q) => q.name === s.name) + 1, R = random(seedOf(s.name + n)), k = 3 + Math.floor(R() * 6), z = 0.12 + R() * 0.2, turn = R() * 6.28, cx = b.x + b.w * (0.3 + R() * 0.4), cy = b.y + b.h * (0.3 + R() * 0.4), far = Math.hypot(b.w, b.h);
  ctx.save(); ctx.beginPath(); ctx.rect(b.x, b.y, b.w, b.h); ctx.clip(); ctx.strokeStyle = ctx.fillStyle = TONE.text; ctx.lineWidth = w * 0.0022; ctx.globalAlpha = 0.28;
  for (let r = w * 0.03; r < far; r += w * 0.017) { ctx.beginPath(); for (let i = 0; i <= 96; i += 1) { const t = i / 96 * Math.PI * 2, q = r * (1 + z * Math.sin(k * t + turn + r / w * 3)); ctx[i ? 'lineTo' : 'moveTo'](cx + Math.cos(t) * q, cy + Math.sin(t) * q); } ctx.stroke(); }
  ctx.globalAlpha = 1; ctx.strokeRect(b.x, b.y, b.w, b.h); ctx.restore();
  const f = Math.min(b.h * 0.62, b.w * 0.5); ctx.textAlign = 'center'; line(ctx, String(n || 1), b.x + b.w / 2, b.y + b.h / 2, f, b.w * 0.8, 900); ctx.textAlign = 'left';
}
// 一样东西都没有、图也没有：这一路的章缩小，错开着盖满一面
function marks(ctx, w, h, trip) {
  const S = trip.stops.length ? trip.stops : [{ name: trip.route }], n = S.length, c = Math.min(n, n <= 3 ? n : Math.ceil(Math.sqrt(n * 1.7))), r = Math.ceil(n / c), a = w * FULL / c, b = h * 0.9 / r, R = random(seedOf(trip.serial)), z = Math.min(a, b) * 0.44;
  S.forEach((s, i) => { const j = Math.floor(i / c), m = j === r - 1 ? n - j * c : c, free = Math.max(0, a / 2 - z), hop = Math.max(0, b / 2 - z); mark(ctx, s, trip, w / 2 + ((i % c) - (m - 1) / 2) * a + (R() - 0.5) * 1.4 * free, h * 0.05 + (j + 0.5) * b + (R() - 0.5) * 1.4 * hop, z, true); });
}
function stop(ctx, w, h, { trip, page, top }) {
  const [s, t] = page.stops;
  if (page.wide && top) { frame(ctx, s, s.image ? { x: 0, y: 0, w, h } : { x: w * L, y: h * 0.1, w: w * FULL, h: h * 0.8 }, w, trip); return; }
  if (page.wide) {
    const n = block(ctx, s.name, { x: w * L, y: h * 0.24, w: w * 0.44, h: h * 0.36 }, w * 0.04, w * 0.073, 800);
    line(ctx, trip.date, w * L, h * 0.24 + n + h * 0.1, w * 0.04, w * 0.44, 500); mark(ctx, s, trip, w * SEAL.x, h * SEAL.y, w * SEAL.r * 0.9); return;
  }
  if (!t) {
    frame(ctx, s, { x: w * L, y: h * 0.1, w: w * 0.52, h: h * 0.8 }, w, trip); const n = block(ctx, s.name, { x: w * 0.6, y: h * 0.11, w: w * 0.355, h: h * 0.26 }, w * 0.034, w * 0.058, 800);
    line(ctx, trip.date, w * 0.6, h * 0.11 + n + h * 0.06, w * 0.034, w * 0.355, 500); mark(ctx, s, trip, w * 0.785, h * 0.68, w * 0.125); return;
  }
  [s, t].forEach((q, i) => {
    const x = w * (L + i * 0.465), a = w * 0.445; frame(ctx, q, { x, y: h * 0.1, w: a, h: h * 0.5 }, w, trip);
    block(ctx, q.name, { x, y: h * 0.66, w: a - w * 0.17, h: h * 0.24 }, w * 0.03, w * 0.048, 800); mark(ctx, q, trip, x + a - w * 0.076, h * 0.775, w * 0.072);
  });
}
// 走过的那条线：第一站在左上，从左到右、再换行，换行的线从两行中间拐过去，最后一点连到最后一站的图上。只有一站就不画线，图或站名占满
function route(ctx, w, { names, image }, b) {
  if (names.length === 1) { const a = image ? b.w * 0.6 : 0; if (image) shot(ctx, image, b.x, b.y, a, b.h); block(ctx, names[0], { x: b.x + (a && a + w * 0.03), y: b.y, w: b.w - (a && a + w * 0.03), h: b.h }, w * SMALL, w * 0.12, 800, true); return; }
  const n = names.length, side = image ? (n > 8 ? 0.2 : 0.26) * w : 0, a = b.w - (side ? side + w * 0.03 : 0), len = Math.max(...names.map((s) => [...s].length)), per = Math.max(2, len <= 6 ? len : Math.ceil(len / 2));
  let best = null;
  for (let c = 1; c <= Math.min(5, n); c += 1) { const r = Math.ceil(n / c), f = Math.min(a / c / per / 1.2, (b.h / r - w * 0.046) / (len > per ? 2.7 : 1.35), w * 0.05); if (!best || f > best.f) best = { c, r, f }; }
  const { c, r, f } = best, P = names.map((_, i) => { const j = Math.floor(i / c), k = i % c; return [b.x + (k + 0.5) * a / c, b.y + b.h * j / r + w * 0.014]; }), end = P[n - 1];
  ctx.strokeStyle = ctx.fillStyle = TONE.text; ctx.lineWidth = w * 0.004; ctx.globalAlpha = 0.5; ctx.beginPath(); P.forEach((p, i) => { if (!i) { ctx.moveTo(p[0], p[1]); return; } const o = P[i - 1]; if (p[1] !== o[1] && c > 1) { const y = p[1] - w * 0.024, e = w * 0.02; ctx.bezierCurveTo(o[0] + a / c * 0.6, o[1], o[0] + a / c * 0.5, y, o[0], y); ctx.lineTo(p[0], y); ctx.bezierCurveTo(p[0] - e * 1.5, y, p[0] - e * 1.5, p[1], p[0], p[1]); } else ctx.lineTo(p[0], p[1]); });
  if (image) ctx.lineTo(b.x + b.w - side, end[1]);
  ctx.stroke(); ctx.globalAlpha = 1;
  P.forEach(([x, y], i) => { ctx.beginPath(); ctx.arc(x, y, w * (i === n - 1 ? 0.013 : 0.009), 0, Math.PI * 2); ctx.fill(); block(ctx, names[i], { x: x - a / c * 0.48, y: y + w * 0.016, w: a / c * 0.96, h: Math.min(b.h / r - w * 0.044, f * 3) }, f, f, 600, true); });
  if (image) shot(ctx, image, b.x + b.w - side, b.y, side, b.h);
}
// 一格一样：有图印图，底下写名字；没图就是一枚签，名字写在签上
function grid(ctx, w, h, list) {
  const n = list.length, c = n <= 3 ? n : n <= 4 ? 2 : n <= 6 ? 3 : 4, r = Math.ceil(n / c), a = w * FULL / c, b = h * 0.84 / r;
  list.forEach((q, i) => {
    const j = Math.floor(i / c), last = j === r - 1 ? n - j * c : c, x = w * L + (w * FULL - last * a) / 2 + (i % c) * a + w * 0.01, y = h * 0.08 + j * b + h * 0.012, p = a - w * 0.02, t = b - h * 0.024, name = q.name ? w * 0.077 : 0;
    ctx.fillStyle = TONE.text;
    if (q.missed) { ctx.save(); ctx.globalAlpha = 0.28; ctx.strokeStyle = TONE.text; ctx.lineWidth = w * 0.003; for (const m of [0, w * 0.012]) ctx.strokeRect(x + m, y + m, p - m * 2, t - m * 2); ctx.restore(); return; }
    if (q.image) { shot(ctx, q.image, x, y, p, t - name); block(ctx, q.name, { x, y: y + t - name, w: p, h: name, fit: true }, w * SMALL, w * 0.036, 600, true); return; }
    const k = Math.min(p, t) * 0.18; ctx.strokeStyle = TONE.text; ctx.lineWidth = w * 0.004; ctx.beginPath(); ctx.moveTo(x + k, y); ctx.lineTo(x + p, y); ctx.lineTo(x + p, y + t); ctx.lineTo(x + k, y + t); ctx.lineTo(x, y + t - k); ctx.lineTo(x, y + k); ctx.closePath(); ctx.stroke();
    ring(ctx, x + k * 0.9, y + t / 2, w * 0.007, w * 0.003); block(ctx, q.name, { x: x + k * 1.5, y, w: p - k * 2, h: t, fit: true }, w * SMALL, w * 0.06, 800, true);
  });
}
// 清点的下半页：纸条、结局那句、三颗骰子，有几样就排几样，占满
function end(ctx, w, h, { trip, book }, dice) {
  const T = [book.clues[book.clues.length - 1], book.said].filter(Boolean), D = dice ? trip.dice : [], tall = T.length ? (D.length ? 0.5 : 0.8) : 0, a = w * (FULL - (T.length - 1) * 0.03) / T.length;
  T.forEach((s, i) => {
    const x = w * L + i * (a + w * 0.03), slip = i === 0 && book.clues.length > 0;
    if (slip) { ctx.fillStyle = TONE.up; ctx.fillRect(x, h * 0.1, a, h * tall); ctx.fillStyle = TONE.text; }
    block(ctx, s, { x: x + a * 0.05, y: h * 0.12, w: a * 0.9, h: h * (tall - 0.04) }, w * SMALL, w * 0.052, slip ? 600 : 400, true);
  });
  const z = T.length ? h * 0.26 : h * 0.5, y = T.length ? h * 0.79 : h * 0.5;
  D.forEach((d, i) => mini.paint(ctx, { x: w / 2 + (i - (D.length - 1) / 2) * w * 0.27, y, size: z }, { kind: 'start', n: d.n }, dice));
  if (!T.length && !D.length) block(ctx, [trip.route, trip.date].filter(Boolean).join(' ') || trip.serial, { x: w * L, y: 0, w: w * FULL, h }, w * SMALL, w * 0.073, 800, true);
}

function paint(ctx, { w, h }, face, seal, photos, dice) {
  const { kind, trip, book } = face, up = kind === 'items' || face.top;
  ctx.fillStyle = TONE[kind] || (up ? TONE.up : TONE.down);
  ctx.fillRect(0, 0, w, h);
  ctx.textBaseline = 'middle';
  const x = w * 0.045;
  const max = w * 0.91;
  if (kind === 'cover') {
    ctx.fillStyle = TONE.coverText;
    ctx.textAlign = 'right';
    line(ctx, trip.year, w * 0.94, h * 0.86, w * 0.07, max, 800);
    ctx.textAlign = 'left';
    return;
  }
  ctx.fillStyle = TONE.text;
  if (kind === 'stop') { stop(ctx, w, h, face); return; }
  if (kind === 'tail' && face.page.kind === 'bag') {
    const { items } = face.page.data, half = Math.ceil(items.length / 2);
    grid(ctx, w, h, up ? items.slice(0, half) : items.slice(half)); return;
  }
  if (kind === 'tail') { paintTail(ctx, { W: w, H: h }, face.page, !!face.top, TONE.text); return; }
  if (kind === 'items') {
    const all = [...new Set(book.pages.flatMap((p) => [...p.up.stops, ...p.down.stops]))].concat({ name: trip.stops.length ? trip.stops[trip.stops.length - 1].name : '', image: book.line.image }).filter((s) => s.image);
    if (book.items.length || all.length) grid(ctx, w, h, (book.items.length ? book.items : all).slice(0, 12)); else marks(ctx, w, h, trip);
    return;
  }
  if (kind === 'end') { end(ctx, w, h, face, dice); return; }
  if (kind === 'up') {
    line(ctx, trip.route, x, h * 0.12, w * 0.028, max, 500);
    if (!(photos || []).length) { const own = trip.said && book.said !== trip.said && book.line.names.length <= 8; route(ctx, w, book.line, { x, y: h * 0.2, w: max, h: h * (own ? 0.58 : 0.72) }); ctx.fillStyle = TONE.text; if (own) line(ctx, trip.said, x, h * 0.88, w * 0.04, max, 400); return; }
    const say = book && book.said === trip.said ? '' : trip.said, one = photos.length === 1, tall = h * (say ? 0.56 : 0.7); // 只有一张就放大居中
    photos.forEach((im, i) => shot(ctx, im, one ? x + w * 0.1 : x + i * w * 0.465, h * 0.21, w * (one ? 0.71 : 0.445), tall));
    line(ctx, say, x, h * 0.88, w * 0.04, max, 400);
    return;
  }
  const small = w * 0.028, side = seal ? w * (SEAL.x - SEAL.r - 0.04) - x : max;   // 盖着章，字让开它
  if (seal) { const z = SEAL.r * 2 * w / 0.96; ctx.drawImage(seal, SEAL.x * w - z / 2, SEAL.y * h - z / 2, z, z); }
  line(ctx, trip.done ? nth(trip) : '', x, h * 0.15, w * FACT, side, 600);
  line(ctx, trip.from, x, h * 0.34, w * 0.073, side, 800);
  line(ctx, trip.to, x, h * 0.54, w * 0.073, side, 800);
  line(ctx, trip.km && `${trip.km} 公里`, x, h * 0.71, w * FACT, side, 600);
  line(ctx, [trip.date, trip.dice.map((d) => d.n).join(' · '), trip.serial].filter(Boolean).join('   '), x, h * 0.9, small, max, 500);
}

module.exports = { paint };
