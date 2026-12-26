// 星尘那本多出来的三种页：走了多少（烫银的大数，底下一道星弧刻度，走过一站亮一颗）、得到的（刻银的圆、奖励是一条条星轨）、路线卡（整跨页刻银线）。
// 单位、画布和 stardust-stop.js 的 paintStop 一样，也只交三块版：红 = 银墨，绿 = 烫银，蓝 = 云母。paintSum(side, sum, o)、paintGot(side, got, o)、paintCard(side, card, o)
// side：'up' 上半页、'down' 下半页、'wide' 整跨页。o 是 paintStop 的那份，再加 x（左上角已经摆好、底下印着轨道的画布）、W、H。
// wide 时 o.up 真只画上半、假只画下半（左上角都是那半页的角），不给就从上半页的角起两半一起画
const { fat, random, nameRows } = require('./kit.js');
const { star, hair, sphere } = require('./stardust-paint.js');
const { fitName, write } = require('./stardust-stop.js');
const { lines } = require('./stardust-bag.js');
const L = require('./sum-lay.js');
const { cut } = require('./route-seat.js');
const TONE = require('./skins/passport-stardust.js');

const LINE = 1.3, TAU = Math.PI * 2, { silver: R_, foil: G_, mica: B_ } = TONE;
const free = (c) => { c.width = 1; c.height = 1; };
const full = (o) => ({ k: 2, D: 2, seed: 7, rest: () => null, ...o });
const over = (x, f) => { x.save(); x.globalCompositeOperation = 'source-over'; f(); x.restore(); };

/* ---------- 字 ---------- */
// 数是烫银：先照字的样子把底下的线擦掉，再压两遍箔，边上勒一道细银。单位是银墨掺夜光
function foil(x, s, a, b, f, D) {
  x.font = `900 ${f}px ${fat}`; over(x, () => { x.lineJoin = 'round'; x.strokeStyle = x.fillStyle = TONE.none; x.lineWidth = f * .09; x.strokeText(s, a, b); x.fillText(s, a, b); });
  x.fillStyle = G_(); x.fillText(s, a, b); x.fillStyle = B_(.8); x.fillText(s, a, b); x.lineJoin = 'round'; x.strokeStyle = R_(.55); x.lineWidth = hair(D, f * .006); x.strokeText(s, a, b);
}
const silver = (x, s, a, b, f) => { x.font = `900 ${f}px ${fat}`; over(x, () => { x.lineJoin = 'round'; x.strokeStyle = TONE.none; x.lineWidth = f * .22; x.strokeText(s, a, b); }); for (const o of [1, .8]) { x.fillStyle = TONE.bright(o); x.fillText(s, a, b); } };
function speak(x, list, D) { x.textAlign = 'left'; x.textBaseline = 'alphabetic'; list.forEach((q) => L.each(x, q, fat, (t, a, b, f, big) => (big ? foil : silver)(x, t, a, b, f, D))); }

/* ---------- 星弧刻度 ----------
   一道很大的弧从页的两边升起来（dir 1 拱起，-1 兜底），短、中、长三种刻度；n 站亮 lit 颗，没走到的留一个空圈 */
function arc(x, W, y, sag, dir, D, n, lit) {
  const c = W * .47, R = (c * c + sag * sag) / (2 * sag), cy = y + dir * R, half = Math.asin(c / R), at = (u, r) => { const t = -Math.PI / 2 * dir + u * half * dir; return [W / 2 + Math.cos(t) * r, cy + Math.sin(t) * r]; }, a0 = -Math.PI / 2 * dir - half, a1 = a0 + half * 2;
  x.lineCap = 'butt'; for (const [r, o, w] of [[R, .95, .9], [R + W * .008, .5, .4]]) { x.strokeStyle = R_(o); x.lineWidth = hair(D, w); x.beginPath(); x.arc(W / 2, cy, r, a0, a1); x.stroke(); }
  x.strokeStyle = R_(.7); x.lineWidth = hair(D, .5); x.beginPath(); for (let i = -60; i <= 60; i += 1) { const u = i / 60, q = R + W * (i % 10 ? i % 5 ? .015 : .020 : .028); x.moveTo(...at(u, R + W * .008)); x.lineTo(...at(u, q)); } x.stroke();
  for (let i = 0; i < n; i += 1) { const [p, q] = at(n > 1 ? -.9 + 1.8 * i / (n - 1) : 0, R), z = Math.min(W * .024, W * .5 / n); over(x, () => { x.fillStyle = TONE.none; x.beginPath(); x.arc(p, q, z * .62, 0, TAU); x.fill(); }); if (i < lit) { x.fillStyle = G_(); star(x, p, q, z * .24, z); } else { x.strokeStyle = R_(.9); x.lineWidth = hair(D, .7); x.beginPath(); x.arc(p, q, z * .4, 0, TAU); x.stroke(); } }
}
function dust(x, W, H, r) { for (let i = 0; i < 60; i += 1) { x.fillStyle = R_(.35 + r() * .5); x.beginPath(); x.arc(r() * W, r() * H, .3 + r() ** 5 * .9, 0, TAU); x.fill(); } }
async function paintSum(side, sum, o) {
  const { x, W, H, ...q } = full(o), one = async (up) => {
    const list = L.lines(side, sum, up), n = Math.min(24, Math.max(sum.total || 0, sum.done || 0)), lit = sum.done ? Math.max(1, Math.round(sum.done / Math.max(sum.total || 0, sum.done) * n)) : 0; dust(x, W, H, random(q.seed + (up ? 301 : 302)));
    // 弧靠着外边：上半页的在顶上拱着，下半页的在底下兜着，字在两道弧中间
    arc(x, W, up ? H * .10 : H * .90, H * .075, up ? 1 : -1, q.D, up ? n : 0, lit); await q.rest(); speak(x, L.pack(x, list, { x: W * .055, y: H * (up ? .17 : .02), w: W * .89, h: H * .81 }, fat, { lead: 1, gap: .55, most: H * .9 }), q.D); await q.rest();
  };
  await (side === 'wide' ? L.both(x, H, q.up, one) : one(side === 'up'));
}

/* ---------- 刻图 ----------
   银线斜着走，粗的地方亮。透明的地方不刻。最亮的地方烫一点金；glow 真就换成夜光，图里的字读得清 */
async function carve(x, im, [bx, by, bw, bh], path, { k, make, rest }, turn = .5, glow = false) {
  const a = Math.max(1, Math.round(bw * k)), b = Math.max(1, Math.round(bh * k)), c = make(a, b), q = c.getContext('2d'), z = Math.max(bw / im.width, bh / im.height), sw = bw / z, sh = bh / z, N = new Uint32Array(256);
  try {
    q.imageSmoothingQuality = 'high'; q.drawImage(im, (im.width - sw) / 2, (im.height - sh) / 2, sw, sh, 0, 0, a, b); await rest(); const lum = (d, i) => (d[i] * 77 + d[i + 1] * 143 + d[i + 2] * 36) >> 8, step = Math.max(40, Math.ceil(9e4 / a)); let all = 0;
    for (let y = 0; y < b; y += step) { const d = q.getImageData(0, y, a, Math.min(step, b - y)).data; for (let i = 0; i < d.length; i += 44) if (d[i + 3] > 128) { N[lum(d, i)] += 1; all += 1; } } await rest();
    const at = (u) => { let s = 0, i = 0; while (i < 255 && (s += N[i]) < all * u) i += 1; return i; }, lo = at(.02), g = 1 / Math.max(36, at(.985) - lo), tone = Float32Array.from({ length: 256 }, (_, i) => Math.min(1, Math.max(0, (i - lo) * g)) ** .82), pitch = 1.7 * k, cs = Math.cos(turn) / pitch, sn = Math.sin(turn) / pitch;
    for (let y = 0; y < b; y += step) {
      const M = q.getImageData(0, y, a, Math.min(step, b - y)), d = M.data; for (let j = 0, i = 0; j < M.height; j += 1) for (let u = 0; u < a; u += 1, i += 4) {
        const l = tone[lum(d, i)] * d[i + 3] / 255, f = u * sn + (j + y) * cs, p = Math.abs(f - Math.floor(f) - .5) * 2, cut = Math.min(1, Math.max(0, (l * 1.18 - p) * 2.2 + .5)), v = l * (.45 + .55 * cut);
        d[i] = 246 * v; const hot = l > (glow ? .6 : .84) ? 235 * Math.min(1, (l - (glow ? .6 : .84)) * 6) * cut : 0; d[i + 1] = glow ? 0 : hot; d[i + 2] = (glow && hot) || 60 * (1 - v) * Math.sqrt(l); d[i + 3] = 255;
      } q.putImageData(M, 0, y); await rest();
    }
    over(x, () => { x.beginPath(); path(); x.clip(); x.drawImage(c, bx, by, bw, bh); });
  } finally { free(c); }
}

/* ---------- 得到的 ---------- */
// 名字放进一块里：几行、多大。min 是最小的字
function fitIn(x, s, w, h, hi, most) { const q = fitName(x, s, w, Math.min(hi, h / 1.2), 0, 1); let best = q; for (let n = 2; n <= most; n += 1) { const M = lines(s, Math.ceil([...s].length / n)); x.font = `900 100px ${fat}`; const f = Math.min(hi, h / M.length / 1.2, w / Math.max(...M.map((t) => x.measureText(t).width / 100))); if (f > best.f * 1.1) best = { L: M, f }; } return best; }
// 没有图的名字刻在圈里、窗里；字会小过 LEAST 的，圈空着，名字写到下面去
const within = (x, it, w, th, W) => { const r = Math.min(w, th) / 2 * .90, cw = Math.min(w, th * .74) - W * .048, q = it.kind === 'badge' ? nameRows(x, it.name, fat, r * 1.42, r * 1.05, W * .1, W * L.LEAST, 1.2) : nameRows(x, it.name, fat, cw, th * .7, W * .1, W * L.LEAST, 1.2); return q.f >= W * L.LEAST ? q : null; };
const middle = (x, q, X, Y) => write(x, q, X, Y - q.f * .6 * q.L.length + q.f * .02, 'center');
// 一枚徽章是一颗星：图刻在圆里，外面一圈刻度；一张卡是一扇窗：图刻在方里，四角各一颗小星。没有图就刻名字
async function piece(x, it, c, W, q) {
  if (it.missed) return q.trace(c);
  if (q.note) q.note({ kind: it.kind, q: it, x: c.x - (c.room - c.w) / 2, y: c.y, w: c.room, h: c.h, paint: (y, z) => piece(y, it, c, W, { ...q, ...z, D: z.k, note: null }) });
  const { x: a, y: b, w, h } = c, inner = !it.image && within(x, it, w, h, W), named = !inner && it.name, nh = named ? Math.min(h * .3, W * L.LEAST * 1.2 * 2.05) : 0, th = h - nh - (named ? W * .010 : 0), X = a + w / 2;
  if (it.kind === 'badge') {
    const r = Math.min(w, th) / 2 * .90, Y = b + th / 2, disc = () => x.arc(X, Y, r * .93, 0, TAU); over(x, () => { x.fillStyle = TONE.none; x.beginPath(); disc(); x.fill(); });
    if (it.image) await carve(x, it.image, [X - r * .93, Y - r * .93, r * 1.86, r * 1.86], disc, q); else { sphere(x, X, Y, r * .9, q.D, R_, .42); over(x, () => { x.globalAlpha = .82; x.fillStyle = TONE.none; x.beginPath(); x.arc(X, Y, r * .72, 0, TAU); x.fill(); }); if (inner) middle(x, inner, X, Y); }
    x.strokeStyle = G_(); x.lineWidth = hair(q.D, W * .0042); x.beginPath(); x.arc(X, Y, r * .955, 0, TAU); x.stroke(); x.strokeStyle = R_(.75); x.lineWidth = hair(q.D, .5); x.beginPath(); for (let i = 0; i < 90; i += 1) { const t = i / 90 * TAU, e = r * (i % 15 ? i % 5 ? 1.045 : 1.065 : 1.10); x.moveTo(X + Math.cos(t) * r, Y + Math.sin(t) * r); x.lineTo(X + Math.cos(t) * e, Y + Math.sin(t) * e); } x.stroke();
  } else {
    const cw = Math.min(w, th * .74), A = X - cw / 2, e = W * .012, box = [A + e, b + e, cw - e * 2, th - e * 2]; over(x, () => { x.fillStyle = TONE.none; x.fillRect(A, b, cw, th); });
    if (it.image) await carve(x, it.image, box, () => x.rect(...box), q); else { x.fillStyle = B_(.2); x.fillRect(...box); if (inner) middle(x, inner, X, b + th / 2); }
    x.strokeStyle = G_(); x.lineWidth = hair(q.D, W * .0036); x.strokeRect(...box); x.strokeStyle = R_(.7); x.lineWidth = hair(q.D, .5); x.strokeRect(A, b, cw, th); x.fillStyle = G_(); for (const [u, v] of [[A, b], [A + cw, b], [A, b + th], [A + cw, b + th]]) star(x, u, v, W * .003, W * .014);
  }
  if (named) { const t = nameRows(x, it.name, fat, c.room, nh, W * .056, W * L.LEAST, 1.2); write(x, t, X, b + th + W * .008, 'center'); }
}
async function things(x, W, H, all, count, q, up) {
  dust(x, W, H, random(q.seed + (up ? 331 : 332))); const top = H * .07, h = H * .86, tw = count ? W * .17 : 0, at = W * .055, bx = at + (tw ? tw + W * .035 : 0);
  // 得到几枚、一共几枚：左边竖着一道星弧，数在弧里
  if (count) {
    const [n, m] = count, p = m > n ? [[String(n), 1], [`/${m}`, .5]] : [[String(n), 1]], f = Math.min(tw / L.wide(x, p, fat), h * .5), u = Math.max(W * L.LEAST, Math.min(f * .4, tw / 3)); speak(x, [{ p, f, x: at, y: H * .5 - u * .7 }], q.D); silver(x, '枚徽章', at, H * .5 + f * .36 + u * .75, u);
    const R = H * 1.1, X = bx - W * .016 - R, e = Math.asin(h * .5 / R); x.strokeStyle = R_(.9); x.lineWidth = hair(q.D, .8); x.beginPath(); x.arc(X, H * .5, R, -e, e); x.stroke(); x.strokeStyle = R_(.6); x.lineWidth = hair(q.D, .45); x.beginPath(); for (let i = -30; i <= 30; i += 1) { const t = i / 30 * e, r = R - W * (i % 5 ? .006 : .012); x.moveTo(X + Math.cos(t) * R, H * .5 + Math.sin(t) * R); x.lineTo(X + Math.cos(t) * r, H * .5 + Math.sin(t) * r); } x.stroke();
  }
  const C = L.cells(all.length, { x: bx, y: top, w: W - at - bx, h }, .80, W * .024); for (let i = 0; i < all.length; i += 1) await piece(x, all[i], C[i], W, q);
}
// 一样奖励一条星轨：左边一颗星，领过的是烫实的，没领的只有一圈线；名字在上面写大，右边写已领、没领
const KIND = { coupon: '券', card: '卡', item: '物' };
function orbit(x, it, b, W, D) {
  const { x: a, y, w, h } = b, Y = y + h / 2, r = Math.min(h * .40, W * .078), X = a + r * 1.12; over(x, () => { x.globalAlpha = .72; x.fillStyle = TONE.none; x.fillRect(a, y, w, h); });
  x.fillStyle = B_(.16); x.fillRect(a, y, w, h); x.strokeStyle = R_(.85); x.lineWidth = hair(D, .8); x.beginPath(); for (const v of [y, y + h]) { x.moveTo(a, v); x.lineTo(a + w, v); } x.stroke(); x.strokeStyle = R_(.55); x.lineWidth = hair(D, .45); x.beginPath(); for (let i = 0; i <= 80; i += 1) { const l = W * (i % 10 ? i % 5 ? .006 : .009 : .014); x.moveTo(a + w * i / 80, y + h); x.lineTo(a + w * i / 80, y + h - l); } x.stroke();
  over(x, () => { x.fillStyle = TONE.none; x.beginPath(); x.arc(X, Y, r, 0, TAU); x.fill(); }); const f = r * 1.1, k = KIND[it.kind] || KIND.item; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.font = `900 ${f}px ${fat}`;
  if (it.taken) { x.fillStyle = G_(); x.beginPath(); x.arc(X, Y, r * .92, 0, TAU); x.fill(); over(x, () => { x.fillStyle = TONE.none; x.fillText(k, X, Y + f * .36); }); } else { x.strokeStyle = R_(); x.lineWidth = hair(D, .9); x.setLineDash([W * .011, W * .008]); x.beginPath(); x.arc(X, Y, r * .92, 0, TAU); x.stroke(); x.setLineDash([]); silver(x, k, X, Y + f * .36, f); }
  const g = Math.max(W * .046, Math.min(W * .070, h * .28)), t = it.taken ? '已领' : '没领', E = a + w - W * .012; x.textAlign = 'right'; silver(x, t, E, Y + g * .36, g);
  const nx = X + r + W * .03, nw = E - g * 2.2 - W * .024 - nx, n = fitIn(x, it.name || '', nw, h * .84, W * .094, 3); write(x, n, nx, Y - n.f * .6 * n.L.length + n.f * .02, 'left');
}
async function rewards(x, W, H, all, q) { const n = all.length, g = W * .028, h = Math.min(H * .5, (H * .86 - g * (n - 1)) / n), y0 = H * .5 - (h * n + g * (n - 1)) / 2; for (let i = 0; i < n; i += 1) { orbit(x, all[i], { x: W * .055, y: y0 + i * (h + g), w: W * .89, h }, W, q.D); await q.rest(); } }
async function paintGot(side, got, o) {
  const { x, W, H, ...q } = full(o), { badges = [], badgeTotal = 0, cards = [], rewards: gifts = [] } = got, all = [...badges.map((v) => ({ ...v, kind: 'badge' })), ...cards.map((v) => ({ ...v, kind: 'card' }))], count = badges.length ? [got.badgeGot || badges.length, badgeTotal] : null;
  if (side === 'up') { if (all.length) await things(x, W, H, all, count, q, true); return; } if (side === 'down') { if (gifts.length) await rewards(x, W, H, gifts, q); return; }
  await L.both(x, H, q.up, async (up) => {
    const list = all.length ? all : gifts;
    if (list.length === 1) { // 只有一样：上半是它，下半把字烫满
      const [it] = list; if (!up) { const s = all.length ? it.name : it.taken ? '已领' : '没领', t = nameRows(x, s, fat, W * .84, H * .62, W * .26, W * L.LEAST, 1.2); dust(x, W, H, random(q.seed + 352)); arc(x, W, H * .90, H * .075, -1, q.D, 0, 0); x.textAlign = 'center'; x.textBaseline = 'alphabetic'; t.L.forEach((v, i) => foil(x, v, W / 2, H * .43 + (i - (t.L.length - 1) / 2) * t.f * 1.16 + t.f * .36, t.f, q.D)); return; }
      if (all.length) await things(x, W, H, [it.image ? { ...it, name: '' } : it], count, q, up); else await rewards(x, W, H, list, q); return;
    }
    if (all.length) await things(x, W, H, L.halves(all, up, count), up ? count : null, q, up); else await rewards(x, W, H, L.halves(gifts, up), q);
  });
}

/* ---------- 路线卡 ----------
   图占满上头，刻成银线，外面一道银框和刻度；结局那一句在图下面 */
async function paintCard(side, card, o) {
  const { x, W, H, ...q } = full(o), C = L.card(card.image, card, W, H * 2, (s, w, h, max) => { const t = tell(x, s, w, h, max, W * L.LEAST); return t && { ...t, h: t.L.length * t.f * LINE }; }), { x: bx, y: by, w: bw, h: bh } = C.pic, part = cut(card.image, C.pic, q.make);
  const draw = async (up) => {
    x.save();
    try {
      x.translate(0, up ? 0 : -H); x.beginPath(); x.rect(0, up ? 0 : H, W, H); x.clip();
      if (up || by + bh > H) {
        await carve(x, part.im, [bx, by, bw, bh], () => x.rect(bx, by, bw, bh), q, .62, true);
        x.strokeStyle = R_(.95); x.lineWidth = hair(q.D, .8); x.strokeRect(bx, by, bw, bh); x.strokeStyle = R_(.55); x.lineWidth = hair(q.D, .45); x.beginPath(); for (let i = 0; i <= 90; i += 1) { const l = W * (i % 10 ? i % 5 ? .006 : .010 : .016); for (const [v, d] of [[by, -1], [by + bh, 1]]) { x.moveTo(bx + bw * i / 90, v + d * W * .004); x.lineTo(bx + bw * i / 90, v + d * (W * .004 + l)); } } x.stroke();
        x.fillStyle = G_(); for (const [u, v] of [[bx, by], [bx + bw, by], [bx, by + bh], [bx + bw, by + bh]]) star(x, u, v, W * .004, W * .02);
      }
      x.textAlign = 'left'; x.textBaseline = 'alphabetic'; const t = up ? null : C.text; if (t) t.q.L.forEach((v, i) => silver(x, v, t.x, t.y + (i + .5) * t.q.f * LINE + t.q.f * .36, t.q.f));
    } finally { x.restore(); } await q.rest();
  };
  try { await (side === 'wide' ? L.both(x, H, q.up, draw) : draw(side === 'up')); } finally { part.off(); }
}
// 结局那一句：一档一档往下试；最小的也放不下，就从后面一句一句去掉
function tell(x, said, w, h, hi, lo) {
  let s = String(said).replace(/\s*\n\s*/g, '').trim();
  for (;;) {
    for (let f = hi; ; f = Math.max(lo, f * .95)) { x.font = `900 ${f}px ${fat}`; const M = lines(s, Math.max(4, Math.floor(w / f))); if (M.length * f * LINE <= h && M.every((t) => x.measureText(t).width <= w)) return { L: M, f }; if (f <= lo) break; }
    const u = s.replace(/[^。！？!?]*[。！？!?]?$/, ''); s = u || [...s].slice(0, Math.floor([...s].length * .85)).join(''); if (!s) return null;
  }
}

module.exports = { paintSum, paintGot, paintCard };
