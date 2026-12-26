// 末世那本多出来的三种页：走了多少（漏版喷漆，橘红那块版没套准）、得到的（两块版的印、撕口的票）、路线卡（整跨页两块版）。
// 单位、画布和 survival-stop.js 的 paintStop 一样：都是印在再生纸上的墨。paintSum(side, sum, o)、paintGot(side, got, o)、paintCard(side, card, o)
// side：'up' 上半页、'down' 下半页、'wide' 整跨页。o 是 paintStop 的那份，再加 x（已经放大好的画布）、W、H。
// wide 时 o.up 真只画上半、假只画下半（左上角都是那半页的角），不给就从上半页的角起两半一起画
const { SEAL, HEX, fat, random, seedOf, nameRows } = require('./kit.js');
const { freeCanvas } = require('./lib/core/canvas.js');
const { plate, whole, phrase, write } = require('./survival-stop.js');
const L = require('./sum-lay.js');
const { cut } = require('./route-seat.js');
const tone = require('./skins/passport-survival.js');

const TAU = Math.PI * 2, LINE = 1.22;
const full = (o) => ({ k: 2, seed: 7, rest: () => null, ...o });

/* ---------- 漏版 ---------- */
// 喷一个字串：橘红先喷、偏一点，青黑压上去，每个字中间留一道连版的筋，边上飘出漆。字越大偏得越多
function spray(x, s, a, b, f, W, R) {
  x.font = `900 ${f}px ${fat}`; const w = x.measureText(s).width, d = Math.max(W * .004, f * .034);
  x.fillStyle = tone.orange(.72); x.fillText(s, a + d, b + d * .6); x.fillStyle = tone.green(1); x.fillText(s, a, b); x.fillStyle = tone.ink; x.globalAlpha = .62; x.fillText(s, a, b);
  x.fillStyle = tone.green(1); const n = Math.round(30 + f / W * 260); for (let i = 0; i < n; i += 1) { x.globalAlpha = .10 + R() * .4; x.beginPath(); x.arc(a + (R() * 1.10 - .05) * w, b - f * .36 + (R() - .5) * f * 1.02, W * (.0006 + R() * R() * .0026), 0, TAU); x.fill(); }
  // 筋、喷漏的小白点：擦掉，露出纸
  x.globalAlpha = 1; x.save(); x.globalCompositeOperation = 'destination-out'; x.fillStyle = tone.solid; let u = a; const t = Math.max(W * .0022, f * .030);
  for (const ch of s) { const v = x.measureText(ch).width; if (!'.,/:1'.includes(ch)) x.fillRect(u + v / 2 - t / 2, b - f * .86, t, f * .98); u += v; }
  for (let i = 0; i < n * 2; i += 1) { x.globalAlpha = .25 + R() * .55; x.beginPath(); x.arc(a + R() * w, b - R() * f * .74, W * (.0005 + R() * R() * .0022), 0, TAU); x.fill(); } x.restore();
}
const ink = (x, s, a, b, f) => { x.font = `900 ${f}px ${fat}`; x.fillStyle = tone.ink; x.fillText(s, a, b); };
function speak(x, list, W, R) { x.textAlign = 'left'; x.textBaseline = 'alphabetic'; list.forEach((q) => L.each(x, q, fat, (t, a, b, f, big) => (big ? spray(x, t, a, b, f, W, R) : ink(x, t, a, b, f)))); }
// 套版的十字：两块版各印一个，没对准
function cross(x, a, b, W) { [[tone.orange(.8), W * .0042, W * .0026], [tone.green(.9), 0, 0]].forEach(([c, p, q]) => { const r = W * .012; x.strokeStyle = c; x.lineWidth = W * .0022; x.beginPath(); x.moveTo(a + p - r * 1.5, b + q); x.lineTo(a + p + r * 1.5, b + q); x.moveTo(a + p, b + q - r * 1.5); x.lineTo(a + p, b + q + r * 1.5); x.moveTo(a + p + r, b + q); x.arc(a + p, b + q, r, 0, TAU); x.stroke(); }); }
/* 这一面的底：斜着的警戒条压在一头，两块版各印一遍，喷得不匀。top 真在上沿，假在下沿 */
function hazard(x, W, H, top, R) {
  const h = H * .062, y = top ? H * .045 : H - H * .045 - h; x.save(); x.beginPath(); x.rect(W * .085, y, W * .83, h); x.clip();
  [[tone.orange(.78), W * .005], [tone.green(.62), 0]].forEach(([c, d], n) => { x.fillStyle = c; for (let i = -2; i < 34; i += 1) { if ((i + n) % 2) continue; const a = W * (.06 + i * .028) + d, t = h * .9; x.beginPath(); x.moveTo(a, y + h); x.lineTo(a + t, y); x.lineTo(a + t + W * .026, y); x.lineTo(a + W * .026, y + h); x.closePath(); x.fill(); } });
  x.globalCompositeOperation = 'destination-out'; x.fillStyle = tone.solid; for (let i = 0; i < 260; i += 1) { x.globalAlpha = .3 + R() * .6; x.beginPath(); x.ellipse(W * (.08 + R() * .84), y + R() * h, W * (.001 + R() * R() * .007), W * (.0006 + R() * .0016), 0, 0, TAU); x.fill(); } x.restore();
  for (const u of [.045, .955]) cross(x, W * u, y + h / 2, W);
}
function sums(x, W, H, list, up, R) { hazard(x, W, H, up, R); speak(x, L.pack(x, list, { x: W * .055, y: H * (up ? .125 : .03), w: W * .885, h: H * .845 }, fat, { lead: .98, gap: .55, most: H * .92 }), W, R); }
async function paintSum(side, sum, o) {
  const { x, W, H, ...q } = full(o), one = async (up) => { sums(x, W, H, L.lines(side, sum, up), up, random(q.seed + (up ? 301 : 302))); await q.rest(); };
  await (side === 'wide' ? L.both(x, H, q.up, one) : one(side === 'up'));
}

/* ---------- 得到的 ---------- */
// 图印成两块版。透明的地方不上墨：先铺成白的再制版，最后照原来的边裁
async function print(x, im, [a, b, w, h], W, q, seed, fine = .55) {
  const k = Math.min(1, 640 / Math.max(im.width, im.height)), c = q.make(Math.max(1, Math.round(im.width * k)), Math.max(1, Math.round(im.height * k))), y = c.getContext('2d'); let p = null;
  try {
    y.fillStyle = tone.stencil; y.fillRect(0, 0, c.width, c.height); y.drawImage(im, 0, 0, c.width, c.height); p = await plate(c, w, h, W, { ...q, seed, fine });
    const z = p.getContext('2d'), s = Math.max(w / im.width, h / im.height), m = w / s, n = h / s; z.globalCompositeOperation = 'destination-in'; z.drawImage(im, (im.width - m) / 2, (im.height - n) * .42, m, n, 0, 0, p.width, p.height); x.drawImage(p, a, b, w, h);
  } finally { freeCanvas(c); if (p) freeCanvas(p); } await q.rest();
}
const hexagon = (x, a, b, r) => { x.beginPath(); HEX.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](a + p[0] * r, b + p[1] * r)); x.closePath(); };
// 名字：写在格子底下，最多两行
const label = (x, s, b, W) => { const t = nameRows(x, s, fat, b.w, b.h, W * .058, W * L.LEAST, 1.12); write(x, t, b.x + b.w / 2, b.y, tone.ink, .5, fat, 900, 1.12); };
// 一枚徽章、一张卡。图占格子上面，名字在下面；没有图就把名字喷在空的那一块里
async function piece(x, it, c, W, q, seed, R) {
  if (it.missed) return q.trace(c);
  if (q.note) q.note({ kind: it.kind, q: it, x: c.x - (c.room - c.w) / 2, y: c.y, w: c.room, h: c.h, paint: (y, z) => piece(y, it, c, W, { ...q, ...z, note: null }, seed, random(seed)) });
  // 没有图：名字喷在圈里、框里；字会太小的，圈空着，名字写到下面去
  const { x: a, y: b, w, h } = c, r0 = Math.min(w, h) / 2, cw0 = Math.min(w, h * .74) - W * .032, bw = it.kind === 'badge' ? r0 * 1.3 : cw0, bh = it.kind === 'badge' ? r0 * .95 : h * .8, fits = !it.image && nameRows(x, it.name, fat, bw, bh, W * .13, W * L.LEAST, 1.1), inner = fits && fits.f >= W * L.LEAST, below = !inner && it.name, nh = Math.min(h * .3, W * L.LEAST * 1.12 * 2.05), th = below ? h - nh - W * .008 : h, X = a + w / 2;
  if (it.kind === 'badge') {
    const r = Math.min(w, th) / 2, Y = b + th / 2; [[tone.orange(.75), W * .0045], [tone.green(.95), 0]].forEach(([s, d]) => { x.strokeStyle = s; x.lineWidth = r * .055; x.beginPath(); x.arc(X + d, Y + d * .6, r * .955, 0, TAU); x.stroke(); });
    if (it.image) { const z = r * 1.72; await print(x, it.image, [X - z / 2, Y - z / 2, z, z], W, q, seed); } else { hexagon(x, X, Y, r * .82); x.strokeStyle = tone.green(.55); x.lineWidth = W * .003; x.stroke(); if (inner) center(x, it.name, { x: X - bw / 2, y: Y - bh / 2, w: bw, h: bh }, W, R); }
  } else {
    const cw = Math.min(w, th * .74), A = X - cw / 2, e = W * .010; [[tone.orange(.75), W * .0045], [tone.green(.95), 0]].forEach(([s, d]) => { x.strokeStyle = s; x.lineWidth = W * .0042; x.strokeRect(A + d + W * .002, b + d * .6 + W * .002, cw - W * .004, th - W * .004); });
    if (it.image) await print(x, it.image, [A + e, b + e, cw - e * 2, th - e * 2], W, q, seed); else if (inner) center(x, it.name, { x: X - bw / 2, y: b + (th - bh) / 2, w: bw, h: bh }, W, R);
  }
  if (below) label(x, it.name, { x: X - c.room / 2, y: b + th + W * .008, w: c.room, h: nh }, W);
}
function center(x, s, b, W, R) { const t = nameRows(x, s, fat, b.w, b.h, W * .13, W * L.LEAST, 1.1); x.textAlign = 'left'; x.textBaseline = 'alphabetic'; t.L.forEach((v, i) => { x.font = `900 ${t.f}px ${fat}`; spray(x, v, b.x + (b.w - x.measureText(v).width) / 2, b.y + b.h / 2 + (i - (t.L.length - 1) / 2) * t.f * 1.1 + t.f * .36, t.f, W, R); }); }
// 几枚：喷在左边一条，得到的大、一共的小
function tally(x, n, all, b, W, R) { const p = all > n ? [[String(n), 1], [`/${all}`, .5]] : [[String(n), 1]], f = Math.min(b.w / L.wide(x, p, fat), b.h * .5), u = Math.min(W * .055, b.w / 3), y = b.y + b.h / 2; speak(x, [{ p, f, x: b.x, y: y - u * .7 }], W, R); ink(x, '枚徽章', b.x, y + f * .36 + u * .75, u); }
async function things(x, W, H, all, count, q, up) {
  const R = random(q.seed + (up ? 331 : 332)), top = H * .07, h = H * .86, tw = count ? W * .17 : 0, b = { x: W * .055 + (tw ? tw + W * .03 : 0), y: top, w: W * .89 - (tw ? tw + W * .03 : 0), h };
  if (count) { tally(x, ...count, { x: W * .055, y: top, w: tw, h }, W, R); x.strokeStyle = tone.green(.5); x.lineWidth = W * .0022; x.setLineDash([W * .011, W * .008]); x.beginPath(); x.moveTo(b.x - W * .016, top); x.lineTo(b.x - W * .016, top + h); x.stroke(); x.setLineDash([]); }
  const C = L.cells(all.length, b, .80, W * .022); for (let i = 0; i < all.length; i += 1) await piece(x, all[i], C[i], W, q, q.seed + 400 + i * 7 + seedOf(all[i].name) % 97, R);
}
/* 一样奖励一张票：左边一条撕口，里头写是哪一种；名字在中间；领过的右边盖红的「已领」、票角剪掉一个，没领的留着空框写「没领」 */
const KIND = { coupon: '券', card: '卡', item: '物' };
function ticket(x, it, b, W, q, seed) {
  const R = random(seed), { x: a, y, w, h } = b, s = Math.min(h * .72, W * .15), cut = Math.min(h * .3, W * .055), e = W * .0045;
  const edge = (d) => { x.beginPath(); x.moveTo(a + d, y + d * .6); if (it.taken) { x.lineTo(a + w - cut + d, y + d * .6); x.lineTo(a + w + d, y + cut + d * .6); } else x.lineTo(a + w + d, y + d * .6); x.lineTo(a + w + d, y + h + d * .6); x.lineTo(a + d, y + h + d * .6); x.closePath(); };
  [[tone.orange(.75), e], [tone.green(.95), 0]].forEach(([c, d]) => { edge(d); x.strokeStyle = c; x.lineWidth = W * .0042; x.stroke(); });
  edge(0); x.save(); x.clip(); x.fillStyle = tone.orange(.16); x.fillRect(a, y, w, h); x.fillStyle = tone.orange(.75); x.fillRect(a, y, s, h); x.restore();
  x.save(); x.globalCompositeOperation = 'destination-out'; x.fillStyle = tone.solid; x.textBaseline = 'alphabetic'; for (let v = y + W * .010; v < y + h; v += W * .021) { x.beginPath(); x.arc(a + s, v, W * .0048, 0, TAU); x.fill(); } for (let i = 0; i < 120; i += 1) { x.globalAlpha = R() * .7; x.beginPath(); x.arc(a + R() * s, y + R() * h, W * (.0006 + R() * R() * .0032), 0, TAU); x.fill(); } x.restore();
  const kind = KIND[it.kind] || KIND.item, f = Math.min(s * .66, h * .6); x.font = `900 ${f}px ${fat}`; x.textAlign = 'left'; ink(x, kind, a + (s - x.measureText(kind).width) / 2, y + h / 2 + f * .36, f);
  // 领没领
  const g = Math.max(W * .046, Math.min(W * .075, h * .30)), sw = g * 2.75, sh = g * 1.6, cx = a + w - sw / 2 - W * .022, cy = y + h / 2 + (it.taken ? h * .04 : 0), t = it.taken ? '已领' : '没领';
  x.save(); x.translate(cx, cy); if (it.taken) x.rotate(-.10 + (R() - .5) * .08); x.strokeStyle = x.fillStyle = it.taken ? tone.red : tone.ink; x.lineWidth = it.taken ? g * .11 : W * .0026; if (!it.taken) x.setLineDash([W * .010, W * .007]); x.strokeRect(-sw / 2, -sh / 2, sw, sh); x.setLineDash([]); x.font = `900 ${g}px ${fat}`; x.textAlign = 'center'; x.textBaseline = 'alphabetic';
  if (it.taken) { x.fillRect(-sw / 2 + g * .14, -sh / 2 + g * .14, sw - g * .28, sh - g * .28); x.globalCompositeOperation = 'destination-out'; } x.fillText(t, 0, g * .36); x.restore();
  const nx = a + s + W * .024, nw = cx - sw / 2 - W * .022 - nx, n = phrase(x, it.name || '', nw, h * .86, W * .10, W * L.LEAST, 1.14); write(x, n, nx, y + (h - n.h) / 2, tone.ink, 0, fat, 900, 1.14);
}
async function rewards(x, W, H, all, q, up) { const n = all.length, g = W * .026, y = H * .07, h = Math.min(H * .52, (H * .86 - g * (n - 1)) / n), y0 = y + (H * .86 - h * n - g * (n - 1)) / 2; for (let i = 0; i < n; i += 1) { ticket(x, all[i], { x: W * .055, y: y0 + i * (h + g), w: W * .885, h }, W, q, q.seed + 500 + i + (up ? 0 : 40)); await q.rest(); } }
async function paintGot(side, got, o) {
  const { x, W, H, ...q } = full(o), { badges = [], badgeTotal = 0, cards = [], rewards: gifts = [] } = got, all = [...badges.map((v) => ({ ...v, kind: 'badge' })), ...cards.map((v) => ({ ...v, kind: 'card' }))], count = badges.length ? [got.badgeGot || badges.length, badgeTotal] : null;
  if (side === 'up') { if (all.length) await things(x, W, H, all, count, q, true); return; } if (side === 'down') { if (gifts.length) await rewards(x, W, H, gifts, q, false); return; }
  await L.both(x, H, q.up, async (up) => {
    // 只有一样：上半是它，下半把名字喷满
    const list = all.length ? all : gifts, big = (s) => { hazard(x, W, H, false, random(q.seed + 351)); center(x, s, { x: W * .07, y: H * .06, w: W * .86, h: H * .78 }, W * 1.6, random(q.seed + 352)); };
    if (list.length === 1) { const [it] = list; if (!up) big(all.length ? it.name : it.taken ? '已领' : '没领'); else if (all.length) await things(x, W, H, [it.image ? { ...it, name: '' } : it], count, q, up); else await rewards(x, W, H, list, q, up); return; }
    if (all.length) await things(x, W, H, L.halves(all, up, count), up ? count : null, q, up); else await rewards(x, W, H, L.halves(gifts, up), q, up);
  });
}

/* ---------- 路线卡 ----------
   图占满上头，结局那一句印在图下面。暗的图把明暗翻过来（颜色不变）再制版：线和站名是墨，底是纸，才认得清 */
async function daylight(im, q) {
  const k = Math.min(1, 1000 / Math.max(im.width, im.height)), c = q.make(Math.round(im.width * k), Math.round(im.height * k)), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, c.width, c.height); await q.rest();
  const step = Math.max(40, Math.ceil(9e4 / c.width)), go = async (f, put) => { for (let y = 0; y < c.height; y += step) { const M = x.getImageData(0, y, c.width, Math.min(step, c.height - y)); f(M.data); if (put) x.putImageData(M, 0, y); await q.rest(); } };
  let sum = 0, n = 0; await go((d) => { for (let i = 0; i < d.length; i += 44) { sum += d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11; n += 1; } }); if (sum / n > 115) return c;
  await go((d) => { for (let i = 0; i < d.length; i += 4) { const r = d[i], g = d[i + 1], b = d[i + 2], hi = Math.max(r, g, b), lo = Math.min(r, g, b), v = 255 - hi - lo + (hi - lo > 90 ? 40 : 0); // 有颜色的线留在橘红那块版上
      d[i] = r + v; d[i + 1] = g + v; d[i + 2] = b + v; } }, true); return c;
}
async function paintCard(side, card, o) {
  const { x, W, H, ...q } = full(o), S = H * 2, C = L.card(card.image, card, W, S, (s, w, h, max) => whole(x, s, w, h, max, W * L.LEAST, fat, 900, LINE)), B = C.pic, part = cut(card.image, B, q.make);
  try { await (side === 'wide' ? L.both(x, H, q.up, draw) : draw(side === 'up')); } finally { part.off(); }
  async function draw(up) {
    x.save(); let im = null, p = null;
    try {
      x.translate(0, up ? 0 : -H); x.beginPath(); x.rect(0, up ? 0 : H, W, H); x.clip();
      if (up || B.y + B.h > H) { im = await daylight(part.im, q); p = await plate(im, B.w, B.h, W, { ...q, seed: q.seed + 360, fine: .5 }); x.drawImage(p, B.x, B.y, B.w, B.h); await q.rest(); }
      if (!up && C.text) write(x, C.text.q, C.text.x, C.text.y, tone.ink);
    } finally { [im, p].forEach((c) => c && freeCanvas(c)); x.restore(); }
  }
}

module.exports = { paintSum, paintGot, paintCard };
