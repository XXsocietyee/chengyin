// 城市那本多出来的几页：走了多远、得到的、路线卡。和 city-stop.js 一样画在透明底上，盖在刻好网纹的卡面上：数是磨白的大字，外面一圈圈荧光刻线。不碰显卡、不碰 wx。
// paintSum / paintGot / paintCard(side, 数据, o)：side 是 'up' | 'down' | 'wide'；o 同 city-stop.js 的 paintStop，另带 x、W、H。wide 时给 o.up 就只画那一面，没给就两面连着画
const { HEX, fat, random, nameRows } = require('./kit.js');
const { setName, count } = require('./city-stop.js');
const { lines } = require('./stardust-bag.js');
const { facts, under, rowsOf, wide, setRow, stack, write, halves, cells, share, crown, foot, lay, font } = require('./sum-fit.js');
const { cut } = require('./route-seat.js');
const { shade } = require('./skins/passport.js');
const TONE = require('./skins/passport-cyber.js');

const LEAN = .30, TAU = Math.PI * 2;   // 刻线斜多少，和图散开的那条边一样
const css = (c) => (c ? `rgb(${c.map((v) => Math.round(v * 255)).join(',')})` : TONE.solid);
const base = (x) => { x.lineJoin = x.lineCap = 'round'; x.textAlign = 'left'; x.textBaseline = 'alphabetic'; };
const inner = ({ W, H }) => ({ x: W * .055, y: W * .040, w: W * .89, h: H - W * .080 });
const drop = (c) => { c.width = c.height = 1; };
// 字底下压暗，网纹不抢字
function dim(x, { W, H }, a = .46) { x.save(); x.translate(W / 2, H / 2); x.scale(W * .5, H * .5); const g = x.createRadialGradient(0, 0, 0, 0, 0, 1.42); g.addColorStop(0, shade(a)); g.addColorStop(.62, shade(a * .92)); g.addColorStop(1, shade(a * .35)); x.fillStyle = g; x.fillRect(-1, -1, 2, 2); x.restore(); }
// 一行剩下的地方刻上斜线，越往右越疏越淡
function hatch(x, a, y, w, h, W) {
  const g = W * .014, s = h * LEAN, n = Math.floor((w - s) / g); if (n < 3) return; x.save(); x.strokeStyle = TONE.ink; x.lineCap = 'butt';
  for (let i = 0; i < n; i += 1) { const u = i / n; x.globalAlpha = .85 * (1 - u) ** 1.4 + .06; x.lineWidth = W * .0052 * (1 - u * .7); x.beginPath(); x.moveTo(a + s + i * g, y); x.lineTo(a + i * g, y + h); x.stroke(); } x.restore();
}
/* 整页最大的那个数：磨白，外面套几圈荧光刻线。先在自己的画布上一圈圈描、一圈圈挖，再盖上白字。unit 竖着跟在后面。高不够就把字拉长 */
async function giant(x, s, unit, b, { W, k, make, rest }) {
  x.font = font(100); const u = unit ? .30 : 0, n = [...unit].length, em = x.measureText(s).width / 100, ring = W * .010, m = ring * 4, f = Math.min((b.w - m) / (em + (u ? u * 1.12 : 0)), (b.h - m) / .72), sy = Math.min(1.42, (b.h - m) / (f * .72)), cap = f * .72 * sy;
  const w = (em + (u ? u * 1.12 : 0)) * f, w0 = em * f, a = b.x + (b.w - w) / 2, bottom = b.y + (b.h + cap) / 2, c = make(Math.ceil((w0 + m * 2) * k), Math.ceil((cap + m * 2) * k)), y = c.getContext('2d');
  y.setTransform(k, 0, 0, k * sy, m * k, (m + cap) * k); y.font = font(f); y.textAlign = 'left'; y.textBaseline = 'alphabetic'; y.lineJoin = 'round'; y.strokeStyle = y.fillStyle = TONE.ink;
  for (let i = 3; i > 0; i -= 1) { y.globalAlpha = [0, .95, .55, .28][i]; y.globalCompositeOperation = 'source-over'; y.lineWidth = ring * 2 * i; y.strokeText(s, 0, 0); y.globalAlpha = 1; y.globalCompositeOperation = 'destination-out'; y.lineWidth = ring * 2 * i - W * .0056; y.strokeText(s, 0, 0); y.fillText(s, 0, 0); }
  y.globalCompositeOperation = 'source-over'; y.fillStyle = TONE.solid; y.fillText(s, 0, 0); y.getImageData(0, 0, 1, 1); x.drawImage(c, a - m, bottom - cap - m, w0 + m * 2, cap + m * 2); drop(c); await rest();
  if (unit) { x.fillStyle = TONE.ink; const q = u * f * .94, lh = Math.min(q * 1.16, cap / n); x.font = font(Math.min(q, lh)); [...unit].forEach((ch, i) => x.fillText(ch, a + w0 + ring * 2.4, bottom - (n - 1 - i) * lh - q * .06)); }
}
// 几站走到第几站：一条线串着六角，走到的实心，没走到的空心
function track(x, { done, total }, b, W) {
  const n = Math.min(total, 24), at = Math.round(done / total * n), z = Math.min(b.h / 2, b.w / n * .36), step = n > 1 ? (b.w - z * 2) / (n - 1) : 0, y = b.y + b.h / 2, px = (i) => b.x + z + i * step; if (n < 2) return;
  x.save(); x.strokeStyle = x.fillStyle = TONE.ink; x.lineWidth = W * .0072; x.beginPath(); x.moveTo(px(0), y); x.lineTo(px(Math.max(0, at - 1)), y); x.stroke();
  for (let i = 0; i < n; i += 1) { x.beginPath(); HEX.forEach((p, j) => x[j ? 'lineTo' : 'moveTo'](px(i) + p[0] * z, y + p[1] * z)); x.closePath(); if (i < at) x.fill(); else { x.lineWidth = W * .004; x.stroke(); } } x.restore();
}
const words = (x) => (s, a, y, f, big, q) => { x.font = font(f); x.fillStyle = big && !(q && /score|best|stops/.test(q.k)) ? TONE.solid : TONE.ink; x.fillText(s, a, y); };
// 几行大字，短的那几行后面刻斜线补满
function poster(x, rows, b, W, weight, most) {
  stack(x, rows, b, { weight: weight || undefined, most, gap: W * .022 }).forEach((r) => {
    write(x, r, words(x)); if (r.at.length > 1) return; const e = r.at[0].x + r.at[0].w + W * .035, h = r.f * .72; hatch(x, e, r.base - h, b.x + b.w - e, h, W);
  });
}
// 数字和单位分开写：只有一样时上页是数、下页接着
async function alone(x, q, up, Z, o) {
  const b = inner(Z), P = q.parts, i = P.length > 2 ? (up ? 0 : 2) : 0;
  if (P.length > 2) { await giant(x, P[i][0], P[i + 1][0], b, o); return; }
  if (up) await giant(x, P[0][0], '', b, o); else poster(x, [[{ k: q.k, parts: [[P[1][0], 1]] }]], b, Z.W, null, Z.H * .46);
}
async function paintSum(side, sum, o) {
  const { x, W, H } = o, Z = { W, H }, F = facts(sum), t = { k: 2, ...o };
  await halves(x, Z, side, o, async (up) => {
    base(x); dim(x, Z); const b = inner(Z);
    if (side === 'down') { poster(x, rowsOf(F.down), b, W, ([q]) => (q.k === 'steps' ? 1.2 : q.k === 'hp' || q.k === 'stamina' || q.k === 'luck' ? .8 : 1), under(sum, H)); await t.rest(); return; }
    const [first, ...more] = F.up; if (!first) return;
    if (side === 'wide') { // 上页一个数占满，下页是其余的
      if (!more.length) { await alone(x, first, up, Z, t); return; }
      if (up) { if (first.k === 'time' && first.parts.length > 2) poster(x, [first.parts.slice(0, 2), first.parts.slice(2)].map((parts) => [{ ...first, parts }]), b, W); else await giant(x, first.parts[0][0], first.parts[1][0], b, t); return; }
      const st = more.find((q) => q.total > 1), th = st ? W * .044 : 0; poster(x, more.map((q) => [q]), { ...b, h: b.h - (st ? th + W * .03 : 0) }, W, null, under(sum, H)); if (st) track(x, st, { x: b.x, y: b.y + b.h - th, w: b.w, h: th }, W); return;
    }
    const low = more.length ? H * .20 : 0, st = more.find((q) => q.total > 1), th = st ? W * .032 : 0, big = { ...b, h: b.h - low - th - (low ? W * .030 : 0) - (th ? W * .018 : 0) };
    if (first.k === 'time' && first.parts.length > 2) poster(x, [[first]], big, W); else await giant(x, first.parts[0][0], first.parts[1][0], big, t);
    if (st) track(x, st, { x: b.x, y: b.y + b.h - low - W * .022 - th, w: b.w, h: th }, W);
    if (more.length) poster(x, [more], { x: b.x, y: b.y + b.h - low, w: b.w, h: low }, W); await t.rest();
  });
}

/* ---------- 得到的 ---------- */
// 没有图的徽章和卡：刻一圈圈转着的多边形，名字定花样
function etch(x, name, w, h) { const r = random([...String(name)].reduce((n, c) => (n * 31 + c.codePointAt(0)) | 0, 7)), n = 3 + Math.floor(r() * 4), t = .05 + r() * .08; x.save(); x.translate(w / 2, h / 2); x.strokeStyle = TONE.ink; for (let i = 0; i < 18; i += 1) { const q = Math.max(w, h) * .72 * .88 ** i; x.rotate(t); x.globalAlpha = .9 - i * .035; x.lineWidth = w * .010; x.beginPath(); for (let j = 0; j < n; j += 1) x[j ? 'lineTo' : 'moveTo'](Math.cos(j / n * TAU) * q, Math.sin(j / n * TAU) * q); x.closePath(); x.stroke(); } x.restore(); }
const HOUSE = { badge: (x, w, h) => { HEX.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](w / 2 + p[0] * h / 2, h / 2 + p[1] * h / 2)); }, card: (x, w, h) => { const r = w * .07; x.moveTo(r, 0); x.arcTo(w, 0, w, h, r); x.arcTo(w, h, 0, h, r); x.arcTo(0, h, 0, 0, r); x.arcTo(0, 0, w, 0, r); } };
// 一枚徽章（六角窗）或一张卡（竖窗），图嵌在卡面里，名字在下面
function gem(x, q, c, kind, o) {
  if (q.missed) return o.trace(c);
  const { W, edge, note } = o; if (note) note({ kind, q, x: c.x, y: c.y, w: c.w, h: c.h, paint: (y) => gem(y, q, c, kind, { W, edge }) });
  const low = foot(q, c.w, W), h = c.h - low, w = kind === 'badge' ? Math.min(c.w, h * .866) : Math.min(c.w, h / 1.32), z = kind === 'badge' ? w / .866 : w * 1.32, im = q.image; x.save(); x.translate(c.x + (c.w - w) / 2, c.y + (h - z) / 2);
  x.beginPath(); HOUSE[kind](x, w, z); x.closePath(); x.save(); x.clip(); x.fillStyle = shade(.55); x.fillRect(0, 0, w, z); if (im) { const v = Math.max(w / im.width, z / im.height); x.drawImage(im, (w - im.width * v) / 2, (z - im.height * v) / 2, im.width * v, im.height * v); } else etch(x, q.name, w, z); x.restore();
  x.beginPath(); HOUSE[kind](x, w, z); x.closePath(); x.lineWidth = W * .0052; x.strokeStyle = kind === 'badge' ? TONE.ink : edge; x.stroke(); x.restore();
  if (low) { const { f, L } = nameRows(x, q.name, fat, c.w * 1.04, low * .94, W * .042, W * .0235, 1.18); x.save(); x.font = font(f); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = TONE.solid; L.forEach((s, i) => x.fillText(s, c.x + c.w / 2, c.y + c.h - low / 2 + W * .004 + (i - (L.length - 1) / 2) * f * 1.12)); x.restore(); }
}
// 一样奖励一条：券两边有缺口，卡是圆角，东西是削了角的。领过的整条是荧光墨，没领的只有刻线
function prize(x, q, c, { W }) {
  const { w, h } = c, r = Math.min(h * .16, W * .03), cut = h * .24, on = q.taken; x.save(); x.translate(c.x, c.y); x.beginPath();
  if (q.kind === 'item') { x.moveTo(cut, 0); x.lineTo(w, 0); x.lineTo(w, h - cut); x.lineTo(w - cut, h); x.lineTo(0, h); x.lineTo(0, cut); } else { x.moveTo(r, 0); x.arcTo(w, 0, w, h, r); if (q.kind === 'coupon') x.arc(w, h / 2, h * .13, -TAU / 4, TAU / 4, true); x.arcTo(w, h, 0, h, r); x.arcTo(0, h, 0, 0, r); if (q.kind === 'coupon') x.arc(0, h / 2, h * .13, TAU / 4, -TAU / 4, true); x.arcTo(0, 0, w, 0, r); }
  x.closePath(); x.lineWidth = W * .0052; x.strokeStyle = TONE.ink; if (on) { x.fillStyle = TONE.ink; x.fill(); } else { x.fillStyle = shade(.5); x.fill(); x.stroke(); }
  const s = on ? '已领' : '没领', f1 = Math.min(h * .34, W * .062), tw = f1 * 2.2, p = Math.max(h * .20, W * .03), room = w - p * 2 - tw - W * .03, { f, L } = setName(q.name, room, h * .84, W * .092, 3); x.textBaseline = 'middle'; x.fillStyle = on ? TONE.name : TONE.solid; x.font = font(f); L.forEach((t, i) => x.fillText(t, p, h / 2 + (i - (L.length - 1) / 2) * f * 1.14));
  x.fillStyle = on ? TONE.name : TONE.ink; x.font = font(f1); x.textAlign = 'right'; x.fillText(s, w - p, h / 2); x.strokeStyle = x.fillStyle; x.lineWidth = W * .0036; x.setLineDash([W * .009, W * .009]); x.beginPath(); x.moveTo(w - p - tw - W * .008, h * .14); x.lineTo(w - p - tw - W * .008, h * .86); x.stroke(); x.restore();
}
function tally(x, got, b, W) {
  const n = (got.badges || []).length, sum = Number(got.badgeTotal) || 0, r = setRow(x, [{ k: 'badge', parts: [[sum > n ? `${n}/${sum}` : String(n), 1], ['枚', .42]] }], b), e = r.at[0].x + r.at[0].w + W * .03, h = r.f * .72; write(x, r, words(x)); hatch(x, e, r.base - h, b.x + b.w - e, h, W);
}
// 一共只有一样：上页是它，下页把名字写满；奖励是一整张跨着中缝的券，上页名字，下页领没领
async function single(x, [kind, q], up, { W, H }, b, o) {
  const big = (s, ink, box) => { const { f, L } = nameRows(x, s, fat, box.w, box.h, H * .5, W * .0235, 1.18); x.save(); x.font = font(f); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = ink; L.forEach((t, i) => x.fillText(t, box.x + box.w / 2, box.y + box.h / 2 + (i - (L.length - 1) / 2) * f * 1.14)); x.restore(); };
  if (kind !== 'rewards') { if (up) gem(x, { ...q, name: '' }, b, kind === 'badges' ? 'badge' : 'card', o); else if (kind === 'badges') { tally(x, { badges: [q], badgeTotal: o.total }, { ...b, h: b.h * .36 }, W); big(q.name, TONE.solid, { ...b, y: b.y + b.h * .42, h: b.h * .58 }); } else big(q.name, TONE.solid, b); await o.rest(); return; }
  const r = W * .035, y0 = up ? b.y : 0, y1 = up ? H : b.y + b.h, s = up ? 1 : -1, near = up ? y0 : y1, fold = up ? y1 : y0; x.beginPath(); x.moveTo(b.x, fold); x.lineTo(b.x, near + r * s); x.arcTo(b.x, near, b.x + r, near, r); x.lineTo(b.x + b.w - r, near); x.arcTo(b.x + b.w, near, b.x + b.w, near + r * s, r); x.lineTo(b.x + b.w, fold);
  if (q.taken) { x.closePath(); x.fillStyle = TONE.ink; x.fill(); } else { x.fillStyle = shade(.5); x.fill(); x.strokeStyle = TONE.ink; x.lineWidth = W * .0052; x.stroke(); }
  big(up ? q.name : q.taken ? '已领' : '没领', q.taken ? TONE.name : up ? TONE.solid : TONE.ink, { x: b.x + W * .05, y: y0 + H * .10, w: b.w - W * .10, h: y1 - y0 - H * .20 }); await o.rest();
}
async function paintGot(side, got, o) {
  const { x, W, H } = o, Z = { W, H }, S = share(got, side), t = { ...o, total: got.badgeTotal, edge: css(o.lamps && o.lamps[1]) };
  await halves(x, Z, side, o, async (up) => {
    const { badges, cards, rewards, one } = S[up ? 'up' : 'down'], b = inner(Z); base(x); dim(x, Z);
    if (one) { await single(x, one, up, Z, b, t); return; }
    if (rewards.length) { cells(rewards.length, b, rewards.length > 3 ? .42 : Math.min(.42, b.h / b.w / rewards.length), W * .022).forEach((c, i) => prize(x, rewards[i], c, t)); await t.rest(); return; }
    // 徽章：顶上一行「3/12 枚」，后面刻斜线；卡接在徽章右边
    const nb = badges.length, nc = cards.length, g = nb && nc ? W * .03 : 0, bw = (b.w - g) * nb / (nb + nc), min = nb ? H * .20 + W * .02 : 0, area = { ...b, y: b.y + min, h: b.h - min };
    const grid = (box) => [cells(nb, { ...box, w: bw }, 1.4, W * .022), cells(nc, { ...box, x: box.x + bw + g, w: box.w - bw - g }, 1.6, W * .022)]; let at = grid(area);
    if (nb) {
      const all = [...at[0], ...at[1]], used = Math.max(...all.map((c) => c.y + c.h)) - Math.min(...all.map((c) => c.y)), h = crown(b.h - W * .02, H, used); tally(x, got, { ...b, h }, W); at = grid({ ...b, y: b.y + h + W * .02, h: b.h - h - W * .02 });
    }
    for (const [i, c] of at[0].entries()) { gem(x, badges[i], c, 'badge', t); await t.rest(); }
    for (const [i, c] of at[1].entries()) { gem(x, cards[i], c, 'card', t); await t.rest(); }
  });
}

/* ---------- 路线卡 ---------- */
// 图嵌进卡里，下边散成斜的刻线，和各站的图一个样；一句话磨白，题名荧光
async function paintCard(side, card, o) {
  const { x, W, H } = o, Z = { W, H }, k = o.k || 2, set = (s, w, h, most, rows) => { let best = { f: 0, L: [s], h: 0 }; for (let r = 1; r <= rows; r += 1) { const L = r > 1 ? lines(s, Math.ceil(count(s) / r) + (r > 1 ? 1 : 0)) : [s]; if (L.length > rows) continue; const f = Math.min(most, w / Math.max(...L.map(count)), h / L.length / 1.3); if (f > best.f + .3) best = { f, L, h: f * 1.3 * L.length }; } return best; };
  const n = card.image.spots ? 4 : 7, P = lay(card, Z, set, { side: W * .012, top: W * .012, bottom: W * (.0105 * n + .012) }), { pic: p } = P, part = cut(card.image, p, o.make), { im } = part, all = side === 'wide' ? side : 'wide';
  await halves(x, Z, all, { up: side === 'wide' ? o.up : side === 'up' }, async (up) => {
    x.save(); x.beginPath(); x.rect(0, 0, W, H); x.clip(); base(x); if (!up) { dim(x, Z, .5); x.translate(0, -H); }
    const c = o.make(Math.ceil(p.w * k), Math.ceil(p.h * k)), y = c.getContext('2d'), v = Math.max(p.w / im.width, p.h / im.height), r = W * .02, g = W * .0105; y.scale(k, k);
    y.beginPath(); y.moveTo(r, 0); y.arcTo(p.w, 0, p.w, p.h, r); y.lineTo(p.w, p.h); y.lineTo(0, p.h); y.arcTo(0, 0, p.w, 0, r); y.closePath(); y.save(); y.clip(); y.drawImage(im, (p.w - im.width * v) / 2, (p.h - im.height * v) / 2, im.width * v, im.height * v); y.restore();
    y.globalCompositeOperation = 'destination-out'; y.fillStyle = TONE.solid; for (let i = 0; i < n; i += 1) { const z = g * (.14 + .72 * (i + 1) / n); y.fillRect(0, p.h - (n - i) * g * .8 + g * .8 - z, p.w, z); } y.getImageData(0, 0, 1, 1); x.drawImage(c, p.x, p.y, p.w, p.h); drop(c); await o.rest();
    x.strokeStyle = css(o.lamps && o.lamps[1]); x.lineWidth = Math.max(1 / k, .8); x.globalAlpha = .9; x.beginPath(); x.moveTo(p.x, p.y + p.h - n * g); x.arcTo(p.x, p.y, p.x + p.w, p.y, r); x.arcTo(p.x + p.w, p.y, p.x + p.w, p.y + p.h, r); x.lineTo(p.x + p.w, p.y + p.h - n * g); x.stroke(); x.globalAlpha = 1;
    x.strokeStyle = TONE.ink; x.lineWidth = W * .0048; x.beginPath(); x.moveTo(p.x, p.y + p.h + g * .5); x.lineTo(p.x + p.w, p.y + p.h + g * .5); x.stroke();
    x.textBaseline = 'middle'; [[P.said, TONE.solid], [P.name, TONE.ink]].forEach(([q, ink]) => { if (!q) return; x.font = font(q.f); x.fillStyle = ink; q.L.forEach((s, i) => x.fillText(s, q.x, q.y + (i + .5) * q.h / q.L.length)); }); x.restore();
  });
  part.off();
}

module.exports = { paintSum, paintGot, paintCard };
