// 纸本各站的章：圆、椭圆、圆角方、六角轮着来，墨是蓝的，每三站有一枚封面桌布那种红。最后一站玩家自己盖的那枚还是 stamp.js 的圆章。不碰 wx
const { fat, HEX, SANS, paw, smooth: sm, random } = require('./kit.js');
const tone = require('../../skins/passport-paper.js');

const TAU = Math.PI * 2, BLUE = [31, 45, 170], RED = tone.desk.map((v) => v * 225);
// 每种的外沿（q 是里外几圈）、日期那条横杠半宽、上下两行字离正中多远、多宽。单位是半径
const KINDS = [
  { path: (x, q) => x.arc(0, 0, q, 0, TAU), bar: .80, rows: [-.40, .36], wide: 1.16, w: 1, h: 1 },
  { path: (x, q) => x.ellipse(0, 0, 1.15 * q + .15 * (q - 1), .86 * q, 0, 0, TAU), bar: .94, rows: [-.35, .34], wide: 1.30, w: 1.17, h: .88 },
  { path: (x, q) => { const a = 1.02 - (1 - q), b = .84 - (1 - q), r = .22 - (1 - q) * .6; x.moveTo(-a + r, -b); [[a, -b, a, b], [a, b, -a, b], [-a, b, -a, -b], [-a, -b, a, -b]].forEach((p) => x.arcTo(...p, r)); }, bar: .86, rows: [-.40, .38], wide: 1.56, w: 1.05, h: .87 },
  { path: (x, q) => HEX.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](p[1] * q * 1.08, p[0] * q * 1.08)), bar: .84, rows: [-.40, .38], wide: 1.12, w: 1.11, h: .97 },
];
const kindOf = (i) => KINDS[i % KINDS.length], inkOf = (i) => (i % 3 === 2 ? RED : BLUE);
const days = (date) => { const [, m, d] = String(date || '').split(/[.\-/]/).map(Number); return m && d ? `${m}月${d}日` : String(date || ''); };

/* 画一枚：i 是第几站（定形状和墨），top 是上面那一行（站名或到站的时间，可以空），R 半径几像素。回一张透明的画布，正中是章心，边长 2.5R */
async function chop(make, R, { i, top, date, route, seed }, rest) {
  const n = Math.round(R * 2.5), c = make(n, n), x = c.getContext('2d'), K = kindOf(i), r = random(seed + 17), [cr, cg, cb] = inkOf(i); x.translate(n / 2, n / 2); x.scale(R, R); x.fillStyle = x.strokeStyle = tone.solid; x.lineJoin = 'round';
  [[.965, .052], [.875, .018]].forEach(([q, w]) => { x.lineWidth = w; x.beginPath(); K.path(x, q); x.closePath(); x.stroke(); });
  // 字用 100 号量，再缩到位：半径一像素的小字号有的机器不认
  const row = (s, y, size, wide, weight, font) => { if (!s) return; x.save(); x.font = `${weight} 100px ${font}`; const f = Math.min(size / 100, wide / Math.max(1, x.measureText(s).width)); x.translate(0, y); x.scale(f, f); x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.fillText(s, 0, 36); x.restore(); };
  x.fillRect(-K.bar, -.19, K.bar * 2, .38); x.globalCompositeOperation = 'destination-out'; row(days(date), 0, .34, K.bar * 1.75, 900, fat); x.globalCompositeOperation = 'source-over';
  if (top) row(top, K.rows[0], .25, K.wide, 900, fat); else paw(x, 0, K.rows[0] - .02, .12);
  row(route, K.rows[1], .165, K.wide, 600, SANS); if (top && K.h > .9) paw(x, 0, .60, .065); await rest();
  // 墨：一边没压实，里头深浅不匀，零星几粒没沾上
  const I = x.getImageData(0, 0, n, n), d = I.data, N = Float32Array.from({ length: 4096 }, r), g = (u, v) => { const a = Math.floor(u), b = Math.floor(v), p = u - a, q = v - b, t = (e, f) => N[((b + f) & 63) * 64 + ((a + e) & 63)]; return (t(0, 0) * (1 - p) + t(1, 0) * p) * (1 - q) + (t(0, 1) * (1 - p) + t(1, 1) * p) * q; }, way = r() * TAU, fx = Math.cos(way), fy = Math.sin(way);
  for (let j = 0, o = 0; j < n; j += 1) for (let k = 0; k < n; k += 1, o += 4) {
    const a = d[o + 3]; if (!a) continue; const u = (k - n / 2) / R, v = (j - n / 2) / R, big = g(u * 6 + 40, v * 6 + 40), fine = g(u * 58 + 90, v * 58 + 90), dry = sm(.35, 1.05, u * fx + v * fy + (big - .5) * .6), grain = sm(.80, .90, g(u * 34 + 9, v * 34 + 9)) * sm(.45, .7, big);
    d[o] = cr; d[o + 1] = cg; d[o + 2] = cb; d[o + 3] = a * (1 - dry * (.22 + .62 * sm(.45, .75, fine)) - big * .10) * (1 - .7 * grain);
  }
  x.putImageData(I, 0, 0); await rest(); return c;
}
// 盖在 (a, b)，歪一点。r 是半径
async function hit(x, a, b, r, mark, { make, rest, k }) {
  const R = random(mark.seed + 63), c = await chop(make, r * k, mark, rest); x.save(); x.translate(a, b); x.rotate((R() - .5) * (mark.lean || .26)); x.globalAlpha = .84 + .14 * R(); x.drawImage(c, -r * 1.25, -r * 1.25, r * 2.5, r * 2.5); x.restore(); c.width = c.height = 1; await rest();
}
/* 这一路的章缩小了盖满一面：一行行错开，歪的方向轮着来 */
function scatter(n, W, H) {
  const c = Math.max(1, Math.min(n, Math.round(Math.sqrt(n * W / H * .92)))), q = Math.ceil(n / c), r = Math.min(W * .94 / (c * 2.12 + (q > 1 && c > 1 ? .35 : 0)), H * .92 / (q * 1.86), H * .40);
  return { r, at: Array.from({ length: n }, (_, i) => { const j = Math.floor(i / c), m = Math.min(c, n - j * c), gx = Math.min(W * .94 / c, r * 3), shift = m === c && q > 1 && c > 1 ? (j % 2 ? 1 : -1) * r * .16 : 0; return { x: W / 2 + (i % c - (m - 1) / 2) * gx + shift, y: H / 2 + (j - (q - 1) / 2) * Math.min(H * .94 / q, r * 2.1) + (q === 1 && n > 1 ? (i % 2 ? 1 : -1) * r * .12 : 0) }; }) };
}
async function album(x, W, H, names, o) { const { r, at } = scatter(names.length, W, H); for (let i = 0; i < names.length; i += 1) await hit(x, at[i].x, at[i].y, r, { i, top: names[i], date: o.date, route: o.route, seed: o.seed + i * 7, lean: .42 }, o); }

module.exports = { hit, album, scatter, kindOf, inkOf, days, KINDS };
