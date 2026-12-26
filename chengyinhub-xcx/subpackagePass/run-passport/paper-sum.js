// 纸本那本多出来的几页：走了多远、得到的、路线卡。数字照钞票的面额刻，别的排成一张票：双线框、横格、撕开的虚线。只有墨，画在透明底上，不碰 wx。
// paintSum / paintGot / paintCard(side, 数据, o)：side 是 'up' | 'down' | 'wide'；o 同 paper-stop.js 的 paintStop，另带 x、W、H。wide 时给 o.up 就只画那一面，没给就两面连着画
const { die, paw, nameRows, fat } = require('./kit.js');
const { paintLine, etch, flow, put, LEAST } = require('./paper-stop.js');
const { rose } = require('./paper-paint.js');
const { facts, under, rowsOf, stack, write, halves, cells, share, crown, foot, lay, font } = require('./sum-fit.js');
const { cut } = require('./route-seat.js');
const tone = require('./skins/passport-paper.js');

const TAU = Math.PI * 2, LINE = tone.rose[0][1];
const inner = ({ W, H }) => ({ x: W * .075, y: W * .058, w: W * .85, h: H - W * .116 });
const pen = (x) => { x.lineJoin = x.lineCap = 'round'; x.textAlign = 'left'; x.textBaseline = 'alphabetic'; x.fillStyle = tone.ink; };
// 票的双线框，四角缺一个小圆
function frame(x, { W, H }) {
  const edge = (m, r) => { x.beginPath(); x.moveTo(m + r, m); x.lineTo(W - m - r, m); x.arc(W - m, m, r, Math.PI, TAU / 4, true); x.lineTo(W - m, H - m - r); x.arc(W - m, H - m, r, -TAU / 4, Math.PI, true); x.lineTo(m + r, H - m); x.arc(m, H - m, r, 0, -TAU / 4, true); x.lineTo(m, m + r); x.arc(m, m, r, TAU / 4, 0, true); x.closePath(); x.stroke(); };
  x.save(); x.strokeStyle = tone.ink; x.lineWidth = W * .0040; edge(W * .026, W * .030); x.lineWidth = W * .0016; edge(W * .036, W * .030); x.restore();
}
const rule = (x, a, y, w, W) => { x.save(); x.strokeStyle = tone.ink; x.lineWidth = W * .0022; x.beginPath(); x.moveTo(a, y); x.lineTo(a + w, y); x.stroke(); x.restore(); };
// 撕开的虚线，一粒粒圆孔
const tear = (x, a, y0, y1, W) => { const g = W * .014, n = Math.max(2, Math.round((y1 - y0) / g)); x.save(); x.fillStyle = tone.ink; for (let i = 0; i <= n; i += 1) { x.beginPath(); x.arc(a, y0 + (y1 - y0) * i / n, W * .0028, 0, TAU); x.fill(); } x.restore(); };
const ink = (x) => (s, a, y, f) => { x.font = font(f); x.fillStyle = tone.ink; x.fillText(s, a, y); };
// 几行横格：数靠左写大，短的那几行后面拉一条波浪细线，像票上防涂改的那条；一行几样中间撕开
function table(x, rows, b, W, weight, most) {
  const g = W * .026, L = stack(x, rows, b, { weight: weight || undefined, most, gap: g });
  L.forEach((r, i) => {
    if (i) rule(x, b.x, r.y - g / 2, b.w, W); write(x, r, ink(x)); r.at.slice(1).forEach((q, j) => { const p = r.at[j]; tear(x, (p.x + p.w + q.x) / 2, r.y + r.h * .12, r.y + r.h * .88, W); });
    const e = r.at[0].x + r.at[0].w + W * .035, n = b.x + b.w - e; if (r.at.length > 1 || n < W * .08) return;
    x.save(); x.strokeStyle = LINE(.75); x.lineWidth = W * .0022; const amp = Math.min(r.f * .30, W * .05), T = W * .032; for (let v = 0; v < 5; v += 1) { x.beginPath(); for (let a = 0; a <= n; a += 2) x[a ? 'lineTo' : 'moveTo'](e + a, r.base - r.f * .36 + Math.sin(a / T * Math.PI + v / 5 * TAU) * amp * Math.min(1, a / T, (n - a) / T)); x.stroke(); } x.restore();
  }); return L;
}
/* 面额：扭索花垫底，数字用细横线刻，周围留一圈白；单位实心写在右下。高不够就把字拉长 */
async function face(x, s, unit, b, W, o, big = 1) {
  x.font = font(100); const n = unit ? [...unit].length * .30 + .10 : 0, em = x.measureText(s).width / 100, f = Math.min(b.w / (em + n), b.h / .77), sy = Math.min(1.45, b.h / (f * .77)), w = (em + n) * f, a = b.x + (b.w - w) / 2, cx = a + em * f / 2, cy = b.y + b.h / 2, cap = f * .72 * sy;
  x.save(); x.beginPath(); x.rect(b.x - W * .03, b.y - W * .012, b.w + W * .06, b.h + W * .024); x.clip(); for (const u of [-1, 0, 1]) { x.save(); x.globalAlpha = u ? .55 : .8; rose(x, { x: b.x + b.w / 2 + u * W * .30, y: cy, r0: W * .05, R: W * (u ? .20 : .30) * big }, o.k); x.restore(); } x.restore(); await o.rest();
  x.save(); x.translate(cx, cy); x.scale(1, sy); x.save(); x.globalCompositeOperation = 'destination-out'; x.font = font(f); x.textAlign = 'center'; x.lineJoin = 'round'; x.lineWidth = W * .026; x.strokeText(s, 0, f * .36); x.fillText(s, 0, f * .36); x.restore(); await etch(x, s, 0, 0, f, o); x.restore();
  if (unit) { const q = f * .30, y = cy + cap / 2 - q * .10, u = a + (em + .10) * f; x.save(); x.font = font(q); x.globalCompositeOperation = 'destination-out'; x.lineWidth = W * .02; x.strokeText(unit, u, y); x.globalCompositeOperation = 'source-over'; x.fillStyle = tone.ink; x.fillText(unit, u, y); x.restore(); }
}
// 走过几站：骰子和爪印轮着盖，和「走过的那条线」一个样；没走到的只有一个圈
function track(x, { done, total }, b, W) {
  const n = Math.min(total, 24), at = Math.round(done / total * n), z = Math.min(b.h / 2, b.w / n * .34), step = n > 1 ? (b.w - z * 2) / (n - 1) : 0, y = b.y + b.h / 2; if (n < 2) return;
  x.save(); x.strokeStyle = x.fillStyle = tone.ink; x.lineWidth = W * .0024; for (let i = 0; i < n; i += 1) { const a = b.x + z + i * step; if (i < at) (i % 2 ? paw : die)(x, a, y, z); else { x.beginPath(); x.arc(a, y, z * .8, 0, TAU); x.stroke(); } if (i < n - 1 && step > z * 2.6) { x.beginPath(); x.moveTo(a + z * 1.25, y); x.lineTo(a + step - z * 1.25, y); x.stroke(); } } x.restore();
}
async function paintSum(side, sum, o) {
  const { x, W, H } = o, Z = { W, H }, F = facts(sum), t = { k: 2, ...o };
  await halves(x, Z, side, o, async (up) => {
    pen(x); frame(x, Z); const b = inner(Z);
    if (side === 'down') { table(x, rowsOf(F.down), b, W, ([q]) => (q.k === 'steps' ? 1.2 : q.k === 'hp' || q.k === 'stamina' || q.k === 'luck' ? .8 : 1), under(sum, H)); await t.rest(); return; }
    const [first, ...more] = F.up; if (!first) return; const P = first.parts, st = more.find((q) => q.total > 1);
    if (side === 'wide') { // 上页一个数占满，下页是其余的；只有一样，数在上、单位在下
      if (up) { await face(x, P[0][0], more.length || P.length > 2 ? P[1][0] : '', b, W, t); return; }
      const rest = [...(P.length > 2 ? [{ ...first, parts: P.slice(2) }] : more.length ? [] : [{ ...first, parts: [[P[1][0], 1]] }]), ...more], th = st ? W * .046 : 0;
      table(x, rest.map((q) => [q]), { ...b, h: b.h - (st ? th + W * .028 : 0) }, W, null, more.length || P.length > 2 ? under(sum, H) : H * .46); if (st) track(x, st, { x: b.x, y: b.y + b.h - th, w: b.w, h: th }, W); await t.rest(); return;
    }
    const low = more.length ? H * .19 : 0, th = st ? W * .034 : 0, g = W * .022, big = { ...b, h: b.h - low - th - (low ? g * 1.5 : 0) - (th ? g : 0) };
    if (P.length > 2) table(x, [[first]], big, W); else await face(x, P[0][0], P[1][0], big, W, t);
    if (st) track(x, st, { x: b.x, y: b.y + b.h - low - g - th, w: b.w, h: th }, W);
    if (more.length) { const y = b.y + b.h - low; rule(x, b.x, y - g * .4, b.w, W); table(x, [more], { x: b.x, y: y + g * .1, w: b.w, h: low - g * .1 }, W); } await t.rest();
  });
}

/* ---------- 得到的 ---------- */
// 一张图照各站的图那样刻成雕线。细一点：gap 跟着 W 走，给它一个小的 W
const print = (x, im, box, o, fine = .62, rim = 0) => paintLine(x, box, { names: [''], image: im, rim }, { ...o, W: o.W * fine });
const named = (x, s, w, h, max, min, lead) => { const q = nameRows(x, s, fat, w, h, max, min, lead); return { ...q, lead, set: `900 ${q.f}px ${fat}` }; };
// 徽章是一枚圆章，外面绕一圈扭索；卡是竖的一张，双线框
async function gem(x, q, c, kind, no, o) {
  if (q.missed) return o.trace(c);
  if (o.note) o.note({ kind, q, x: c.x, y: c.y, w: c.w, h: c.h, paint: (y, z) => gem(y, q, c, kind, no, { ...o, ...z, note: null }) });
  const { W } = o, low = foot(q, c.w, W), h = c.h - low, cx = c.x + c.w / 2, cy = c.y + h / 2, w = kind === 'badge' ? Math.min(c.w, h) : Math.min(c.w, h / 1.32), z = kind === 'badge' ? w : w * 1.32, box = { x: cx - w / 2, y: cy - z / 2, w, h: z };
  if (kind === 'badge') { const R = w / 2; if (q.image) { x.save(); x.beginPath(); x.arc(cx, cy, R * .84, 0, TAU); x.clip(); const e = R * .95; await print(x, q.image, { x: cx - e, y: cy - e, w: e * 2, h: e * 2 }, o); x.restore(); rose(x, { x: cx, y: cy, r0: R * .84, R }, o.k, tone.ink); } else { rose(x, { x: cx, y: cy, r0: R * .30, R }, o.k, tone.ink); x.fillStyle = tone.ink; (no % 2 ? paw : die)(x, cx, cy, R * .20); } } else {
    x.save(); x.strokeStyle = tone.ink; x.lineWidth = W * .0040; x.strokeRect(box.x, box.y, w, z); x.lineWidth = W * .0016; const m = w * .045; x.strokeRect(box.x + m, box.y + m, w - m * 2, z - m * 2); x.beginPath(); x.rect(box.x + m, box.y + m, w - m * 2, z - m * 2); x.clip();
    if (q.image) await print(x, q.image, { x: box.x - w * .04, y: box.y - z * .04, w: w * 1.08, h: z * 1.08 }, o); else { rose(x, { x: cx, y: cy, r0: w * .12, R: w * .62 }, o.k); x.fillStyle = tone.ink; (no % 2 ? die : paw)(x, cx, cy, w * .09); } x.restore();
  }
  if (low) { const s = named(x, q.name, c.w * 1.04, low, W * .042, W * LEAST, 1.14); put(x, s, cx, c.y + c.h - low + (low - s.h) / 2 + W * .003, 'center'); }
  await o.rest();
}
// 一样奖励一张票根：左边撕开的虚线外是「已领」「没领」，领过的那一截是实心的墨。东西没有缺口，卡是圆角
function prize(x, q, c, { W, k }) {
  const { w, h } = c, on = q.taken, r = q.kind === 'coupon' ? h * .12 : q.kind === 'card' ? W * .024 : 0, sw = Math.max(h * .62, W * .15); x.save(); x.translate(c.x, c.y);
  const shape = () => { x.beginPath(); if (q.kind === 'coupon') { x.moveTo(r, 0); x.lineTo(w - r, 0); x.arc(w, 0, r, Math.PI, TAU / 4, true); x.lineTo(w, h - r); x.arc(w, h, r, -TAU / 4, Math.PI, true); x.lineTo(r, h); x.arc(0, h, r, 0, -TAU / 4, true); x.lineTo(0, r); x.arc(0, 0, r, TAU / 4, 0, true); } else if (r) { x.moveTo(r, 0); x.arcTo(w, 0, w, h, r); x.arcTo(w, h, 0, h, r); x.arcTo(0, h, 0, 0, r); x.arcTo(0, 0, w, 0, r); } else x.rect(0, 0, w, h); x.closePath(); };
  x.save(); shape(); x.clip(); x.globalAlpha = .28; rose(x, { x: w - sw * .9, y: h / 2, r0: h * .18, R: h * .9 }, k); x.globalAlpha = 1; if (on) { x.fillStyle = tone.ink; x.fillRect(0, 0, sw, h); } x.restore();
  shape(); x.strokeStyle = tone.ink; x.lineWidth = W * .0040; x.stroke(); if (!on) tear(x, sw, h * .1, h * .9, W);
  const s = on ? '已领' : '没领', f = Math.min(sw * .34, h * .40, W * .062); x.font = font(f); x.textAlign = 'center'; if (on) x.globalCompositeOperation = 'destination-out'; x.fillStyle = tone.ink; x.fillText(s, sw / 2, h / 2 + f * .36); x.globalCompositeOperation = 'source-over';
  const p = W * .034, t = flow(x, q.name, w - sw - p * 2, h * .86, { size: Math.min(W * .092, h * .5), least: W * LEAST * 1.2, lines: 3, lead: 1.16 }); put(x, t, sw + p, h / 2 - t.h / 2, 'left'); x.restore();
}
function tally(x, got, b, W) { const n = (got.badges || []).length, sum = Number(got.badgeTotal) || 0; table(x, [[{ k: 'badge', parts: [[sum > n ? `${n}/${sum}` : String(n), 1], ['枚', .42]] }]], b, W); rule(x, b.x, b.y + b.h + W * .010, b.w, W); }
// 一共只有一样：上页是它，下页把名字写满；奖励是一整张跨着中缝的票，上页名字，下页领没领，领过的那半是实心的墨
async function single(x, [kind, q], up, { W, H }, b, o) {
  const big = (s, box, out) => { const t = named(x, s, box.w, box.h, H * .46, W * LEAST, 1.18); x.save(); if (out) x.globalCompositeOperation = 'destination-out'; put(x, t, box.x + box.w / 2, box.y + (box.h - t.h) / 2, 'center'); x.restore(); };
  if (kind !== 'rewards') { if (up) await gem(x, { ...q, name: '' }, b, kind === 'badges' ? 'badge' : 'card', 0, o); else if (kind === 'badges') { tally(x, { badges: [q], badgeTotal: o.total }, { ...b, h: b.h * .34 }, W); big(q.name, { ...b, y: b.y + b.h * .42, h: b.h * .58 }); } else big(q.name, b); await o.rest(); return; }
  const r = W * .045, near = up ? b.y : b.y + b.h, fold = up ? H : 0, s = up ? 1 : -1, edge = () => { x.beginPath(); x.moveTo(b.x, fold); x.lineTo(b.x, near + r * s); x.quadraticCurveTo(b.x + r, near + r * s, b.x + r, near); x.lineTo(b.x + b.w - r, near); x.quadraticCurveTo(b.x + b.w - r, near + r * s, b.x + b.w, near + r * s); x.lineTo(b.x + b.w, fold); }; edge();
  if (!up && q.taken) { x.closePath(); x.fill(); } else { x.save(); x.clip(); x.globalAlpha = .35; rose(x, { x: W / 2, y: fold, r0: H * .12, R: H * .80 }, o.k); x.restore(); edge(); x.strokeStyle = tone.ink; x.lineWidth = W * .0040; x.stroke(); }
  big(up ? q.name : q.taken ? '已领' : '没领', { x: b.x + W * .05, y: H * .14, w: b.w - W * .10, h: H * .72 }, !up && q.taken); await o.rest();
}
async function paintGot(side, got, o) {
  const { x, W, H } = o, Z = { W, H }, S = share(got, side), t = { k: 2, ...o };
  await halves(x, Z, side, o, async (up) => {
    const { badges, cards, rewards, one } = S[up ? 'up' : 'down'], b = { x: W * .055, y: W * .045, w: W * .89, h: H - W * .090 }; pen(x);
    if (one) { await single(x, one, up, Z, b, { ...t, total: got.badgeTotal }); return; }
    if (rewards.length) { cells(rewards.length, b, rewards.length > 3 ? .42 : Math.min(.42, b.h / b.w / rewards.length), W * .024).forEach((c, i) => prize(x, rewards[i], c, t)); await t.rest(); return; }
    // 徽章：顶上一行「3/12 枚」，底下一条细线；卡接在徽章右边
    const nb = badges.length, nc = cards.length, g = nb && nc ? W * .03 : 0, bw = (b.w - g) * nb / (nb + nc), gap = W * .026, min = nb ? H * .20 + gap : 0;
    const grid = (box) => [cells(nb, { ...box, w: bw }, 1.28, W * .022), cells(nc, { ...box, x: box.x + bw + g, w: box.w - bw - g }, 1.6, W * .022)]; let at = grid({ ...b, y: b.y + min, h: b.h - min });
    if (nb) { const all = [...at[0], ...at[1]], used = Math.max(...all.map((c) => c.y + c.h)) - Math.min(...all.map((c) => c.y)), h = crown(b.h - gap, H, used); tally(x, got, { ...b, h }, W); at = grid({ ...b, y: b.y + h + gap, h: b.h - h - gap }); }
    for (const [i, c] of at[0].entries()) await gem(x, badges[i], c, 'badge', i, t);
    for (const [i, c] of at[1].entries()) await gem(x, cards[i], c, 'card', i, t);
  });
}

/* ---------- 路线卡 ---------- */
// 图照各站的图刻成雕线，四边淡进纸里；底下一条双线，结局那句和题名是实心的墨
async function paintCard(side, card, o) {
  const { x, W, H } = o, Z = { W, H }, t = { k: 2, ...o }, set = (s, w, h, most, lines) => flow(x, s, w, h, { size: most, least: W * LEAST, lines, lead: 1.32 }), rim = card.image.spots ? .03 : 0, P = lay(card, Z, set, { side: W * .004, top: W * .004, bottom: W * .004, rim }), { pic: p } = P, part = cut(card.image, p, t.make);
  await halves(x, Z, 'wide', { up: side === 'wide' ? o.up : side === 'up' }, async (up) => {
    x.save(); x.beginPath(); x.rect(0, 0, W, H); x.clip(); pen(x); if (!up) x.translate(0, -H);
    await print(x, part.im, p, t, .72, rim);
    const y = p.y + p.h + H * .010; x.strokeStyle = tone.ink; x.lineWidth = W * .0040; x.beginPath(); x.moveTo(W * .045, y); x.lineTo(W * .955, y); x.stroke(); x.lineWidth = W * .0016; x.beginPath(); x.moveTo(W * .045, y + W * .008); x.lineTo(W * .955, y + W * .008); x.stroke();
    [P.said, P.name].forEach((q) => { if (q) put(x, q, q.x, q.y, 'left'); }); x.restore(); await t.rest();
  });
  part.off();
}

module.exports = { paintSum, paintGot, paintCard };
