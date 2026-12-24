// 一面纸画什么：平纸、图、字、章。画不出 WebGL 的手机看的就是它。
// paint(ctx, {w, h}, face, seal, photos, dice)：按页面像素画，外面已经按屏幕倍数放大过。seal 是印好的那张画布，photos 最多两张玩家拍的，dice 是骰子的料（share.js 的 stuff）。
const SANS = '"CyHei","PingFang SC","Noto Sans SC",sans-serif';
const TONE = require('../../skins/passport.js');
const mini = require('../../core/die-mini.js');
const { SEAL } = require('./kit.js');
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


// 折行：一行最多 n 个字，两行差不多长
const rows = (s, n) => { const a = [...s], k = Math.ceil(a.length / n), m = Math.ceil(a.length / k); return Array.from({ length: k }, (_, i) => a.slice(i * m, i * m + m).join('')); };
// 一段字放进一格：能多大就多大，折行，不小于 least。mid 居中
function block(ctx, s, b, least, most, weight, mid) {
  if (!s) return 0;
  let f = most; const n = () => Math.max(1, Math.floor(b.w / f / 1.02));
  while (f > least && rows(s, n()).length * f * 1.35 > b.h) f -= 0.5;
  const list = rows(s, n()), y0 = b.y + (mid ? (b.h - list.length * f * 1.35) / 2 : 0);
  ctx.textAlign = mid ? 'center' : 'left';
  list.forEach((r, i) => line(ctx, r, b.x + (mid ? b.w / 2 : 0), y0 + (i + 0.5) * f * 1.35, f, b.w, weight));
  ctx.textAlign = 'left';
  return list.length * f * 1.35;
}
const ring = (ctx, x, y, r, width) => { ctx.lineWidth = width; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke(); };
// 一站的章：两道圈，里头站名、日期，歪一点
function mark(ctx, s, trip, x, y, r) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(-0.16); ctx.globalAlpha = 0.8;
  ring(ctx, 0, 0, r, r * 0.07); ring(ctx, 0, 0, r * 0.86, r * 0.025);
  block(ctx, s.name || trip.route, { x: -r * 0.66, y: -r * 0.52, w: r * 1.32, h: r * 0.72 }, r * 0.17, r * 0.34, 800, true);
  ctx.textAlign = 'center'; line(ctx, trip.date.slice(5), 0, r * 0.45, r * 0.28, r * 1.2, 600);
  ctx.restore();
}
// 没有图的地方：一格浅底，里头是站名
function frame(ctx, s, b, w) {
  if (s.image) { shot(ctx, s.image, b.x, b.y, b.w, b.h); return; }
  ctx.globalAlpha = 0.35; ctx.strokeStyle = TONE.text; ctx.lineWidth = w * 0.003; ctx.strokeRect(b.x, b.y, b.w, b.h); ctx.globalAlpha = 1;
  block(ctx, s.name, { x: b.x + b.w * 0.1, y: b.y, w: b.w * 0.8, h: b.h }, w * SMALL, w * 0.09, 800, true);
}
function stop(ctx, w, h, { trip, page, top }) {
  const [s, t] = page.stops;
  if (page.wide && top) { frame(ctx, s, s.image ? { x: 0, y: 0, w, h } : { x: w * L, y: h * 0.1, w: w * FULL, h: h * 0.8 }, w); return; }
  if (page.wide) {
    const n = block(ctx, s.name, { x: w * L, y: h * 0.24, w: w * 0.44, h: h * 0.36 }, w * 0.04, w * 0.073, 800);
    line(ctx, s.time, w * L, h * 0.24 + n + h * 0.1, w * 0.04, w * 0.44, 500); mark(ctx, s, trip, w * SEAL.x, h * SEAL.y, w * SEAL.r * 0.9); return;
  }
  if (!t) {
    frame(ctx, s, { x: w * L, y: h * 0.1, w: w * 0.52, h: h * 0.8 }, w); const n = block(ctx, s.name, { x: w * 0.6, y: h * 0.11, w: w * 0.355, h: h * 0.26 }, w * 0.034, w * 0.058, 800);
    line(ctx, s.time, w * 0.6, h * 0.11 + n + h * 0.06, w * 0.034, w * 0.355, 500); mark(ctx, s, trip, w * 0.785, h * 0.68, w * 0.125); return;
  }
  [s, t].forEach((q, i) => {
    const x = w * (L + i * 0.465), a = w * 0.445; frame(ctx, q, { x, y: h * 0.1, w: a, h: h * 0.5 }, w);
    const n = block(ctx, q.name, { x, y: h * 0.64, w: a - w * 0.17, h: h * 0.17 }, w * 0.03, w * 0.044, 800);
    line(ctx, q.time, x, h * 0.64 + n + h * 0.045, w * 0.03, a - w * 0.17, 500); mark(ctx, q, trip, x + a - w * 0.076, h * 0.775, w * 0.072);
  });
}
// 走过的那条线：站名一格一格来回排，点连成一条，最后一点连到最后一站的图上
function route(ctx, w, { names, image }, b) {
  const n = names.length, side = image ? (n > 8 ? 0.2 : 0.32) * w : 0, a = b.w - (side ? side + w * 0.03 : 0), len = Math.max(...names.map((s) => [...s].length)), per = Math.max(2, Math.ceil(len / 2));
  let best = null;
  for (let c = 1; c <= Math.min(5, n); c += 1) { const r = Math.ceil(n / c), f = Math.min(a / c / per / 1.08, (b.h / r - w * 0.034) / (len > per ? 2.7 : 1.35), w * 0.05); if (!best || f > best.f) best = { c, r, f }; }
  const { c, r, f } = best, P = names.map((_, i) => { const j = Math.floor(i / c), k = i % c; return [b.x + ((j % 2 ? c - 1 - k : k) + 0.5) * a / c, b.y + b.h * j / r + w * 0.014]; }), end = P[n - 1];
  ctx.strokeStyle = ctx.fillStyle = TONE.text; ctx.lineWidth = w * 0.004; ctx.globalAlpha = 0.5; ctx.beginPath(); P.forEach((p, i) => ctx[i ? 'lineTo' : 'moveTo'](p[0], p[1]));
  if (image) ctx.lineTo(b.x + b.w - side, end[1]);
  ctx.stroke(); ctx.globalAlpha = 1;
  P.forEach(([x, y], i) => { ctx.beginPath(); ctx.arc(x, y, w * (i === n - 1 ? 0.013 : 0.009), 0, Math.PI * 2); ctx.fill(); block(ctx, names[i], { x: x - a / c * 0.48, y: y + w * 0.018, w: a / c * 0.96, h: b.h / r }, f, f, 600, true); });
  if (image) shot(ctx, image, b.x + b.w - side, b.y, side, b.h);
}
// 一格一样：有图印图，底下写名字；没图就是一枚签，名字写在签上
function grid(ctx, w, h, list) {
  const n = list.length, c = n <= 3 ? n : n <= 4 ? 2 : n <= 6 ? 3 : 4, r = Math.ceil(n / c), a = w * FULL / c, b = h * 0.84 / r;
  list.forEach((q, i) => {
    const j = Math.floor(i / c), last = j === r - 1 ? n - j * c : c, x = w * L + (w * FULL - last * a) / 2 + (i % c) * a + w * 0.01, y = h * 0.08 + j * b + h * 0.012, p = a - w * 0.02, t = b - h * 0.024, name = q.name ? w * 0.077 : 0;
    ctx.fillStyle = TONE.text;
    if (q.image) { shot(ctx, q.image, x, y, p, t - name); block(ctx, q.name, { x, y: y + t - name, w: p, h: name }, w * SMALL, w * 0.036, 600, true); return; }
    const k = Math.min(p, t) * 0.18; ctx.strokeStyle = TONE.text; ctx.lineWidth = w * 0.004; ctx.beginPath(); ctx.moveTo(x + k, y); ctx.lineTo(x + p, y); ctx.lineTo(x + p, y + t); ctx.lineTo(x + k, y + t); ctx.lineTo(x, y + t - k); ctx.lineTo(x, y + k); ctx.closePath(); ctx.stroke();
    ring(ctx, x + k * 0.9, y + t / 2, w * 0.007, w * 0.003); block(ctx, q.name, { x: x + k * 1.5, y, w: p - k * 2, h: t }, w * SMALL, w * 0.06, 800, true);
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
  if (kind === 'items') {
    const all = [...new Set(book.pages.flatMap((p) => [...p.up.stops, ...p.down.stops]))].concat({ name: trip.to || trip.from, image: book.line.image }).filter((s) => s.image);
    if (book.items.length || all.length) grid(ctx, w, h, (book.items.length ? book.items : all).slice(0, 12)); else route(ctx, w, book.line, { x, y: h * 0.12, w: max, h: h * 0.78 });
    return;
  }
  if (kind === 'end') { end(ctx, w, h, face, dice); return; }
  if (kind === 'up') {
    line(ctx, trip.route, x, h * 0.12, w * 0.028, max, 500);
    if (!(photos || []).length) { const own = trip.said && book.said !== trip.said && book.line.names.length <= 8; route(ctx, w, book.line, { x, y: h * 0.2, w: max, h: h * (own ? 0.58 : 0.72) }); ctx.fillStyle = TONE.text; if (own) line(ctx, trip.said, x, h * 0.88, w * 0.04, max, 400); return; }
    (photos || []).forEach((im, i) => shot(ctx, im, x + i * w * 0.465, h * 0.21, w * 0.445, h * 0.56));
    line(ctx, trip.said, x, h * 0.88, w * 0.04, max, 400);
    return;
  }
  const small = w * 0.028, side = seal ? w * (SEAL.x - SEAL.r - 0.04) - x : max;   // 盖着章，字让开它
  if (seal) { const z = SEAL.r * 2 * w / 0.96; ctx.drawImage(seal, SEAL.x * w - z / 2, SEAL.y * h - z / 2, z, z); }
  line(ctx, trip.done ? `第 ${trip.done} 站 / 共 ${trip.total} 站` : '', x, h * 0.16, small, side, 500);
  line(ctx, trip.from, x, h * 0.34, w * 0.073, side, 800);
  line(ctx, trip.to, x, h * 0.54, w * 0.073, side, 800);
  line(ctx, trip.km && `走了 ${trip.km} 公里`, x, h * 0.7, small, side, 500);
  line(ctx, [trip.date, trip.dice.map((d) => d.n).join(' · '), trip.serial].filter(Boolean).join('   '), x, h * 0.9, small, max, 500);
}

module.exports = { paint };
