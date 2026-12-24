// 数页、得到的、路线卡，城市和纸本共用的那点数：写什么字、排几行、多大。只有数和量字，不画颜色、不碰 wx
const { fat } = require('./kit.js');

const UNIT = .42, AIR = .16;   // 单位和名字是数字的几成；挨着空多少
const HOLD = { w: 216, h: 56 };   // 路线卡右下角留给两颗按钮的那一块（200 × 44 加一圈空），css 像素

const has = (v) => v !== null && v !== undefined && v !== '' && !(typeof v === 'number' && Number.isNaN(v));
const comma = (v) => (Number.isFinite(Number(v)) ? String(Math.round(Number(v))).replace(/\B(?=(\d{3})+$)/g, ',') : String(v));
// 一项写成几段：[字, 数字的几成]
const clock = (m) => { const n = Math.max(0, Math.round(Number(m))), h = Math.floor(n / 60), q = n % 60; return [...(h ? [[String(h), 1], ['小时', UNIT]] : []), ...(q || !h ? [[String(q), 1], [h ? '分' : '分钟', UNIT]] : [])]; };
const far = (v) => (Number.isFinite(Number(v)) ? String(Math.round(Number(v) * 10) / 10) : String(v));

// 没有的键不出现。up 是上半的三样，down 是下半的几样
function facts(s) {
  const up = [], down = [], add = (L, k, v, parts) => { if (has(v)) L.push({ k, parts: parts(v) }); }, one = (name, unit) => (v) => [[name, UNIT], [comma(v), 1], ...(unit ? [[unit, UNIT]] : [])];
  add(up, 'km', s.km, (v) => [[far(v), 1], ['公里', UNIT]]); add(up, 'time', s.minutes, clock);
  if (has(s.done)) up.push({ k: 'stops', done: Number(s.done), total: Math.max(Number(s.total) || 0, Number(s.done)), parts: [[Number(s.total) > Number(s.done) ? `${s.done}/${s.total}` : String(s.done), 1], ['站', UNIT]] });
  add(down, 'steps', s.steps, (v) => [[comma(v), 1], ['步', UNIT]]); add(down, 'score', s.score, one('解谜', '分')); add(down, 'best', s.best, one('最佳', '分'));
  add(down, 'hp', s.hp, one('HP')); add(down, 'stamina', s.stamina, one('体力')); add(down, 'luck', s.luck, one('幸运'));
  return { up, down };
}
// 有距离的时候别的数最大多大：距离才是整页最大的
const under = (s, H) => (has(s.km) ? H * .56 : undefined);
// 下半排几行：三样以内一样一行；多了就步数一行、分数一行、剩下的一行；没有步数，两个分数各一行
function rowsOf(L) {
  if (L.length < 4) return L.map((q) => [q]);
  return [...(L[0].k === 'steps' ? [['steps'], ['score', 'best']] : [['score'], ['best']]), ['hp', 'stamina', 'luck']].map((g) => L.filter((q) => g.includes(q.k))).filter((g) => g.length);
}

const font = (f) => `900 ${f}px ${fat}`;
// 字号是 1 时一项多宽
function wide(x, parts) { x.font = font(100); return parts.reduce((w, [s, k]) => w + x.measureText(s).width / 100 * k, 0) + AIR * (parts.length - 1); }
// 一行几项：字号取放得下的最大，几项左右撑开。数字高约字号的 .72，有逗号的底下多留一点。回 {f, base, at: [{q, x, w}]}
function setRow(x, items, box, { gap = .62, most = 1e9 } = {}) {
  const W = items.map((q) => wide(x, q.parts)), all = W.reduce((a, b) => a + b, 0), low = items.some((q) => q.parts.some(([s]) => /,/.test(s))) ? .12 : 0, f = Math.min(most, box.h / (.80 + low), box.w / (all + gap * (items.length - 1))), free = items.length > 1 ? (box.w - all * f) / (items.length - 1) : 0;
  let a = box.x; return { f, base: box.y + box.h / 2 + f * (.36 - low / 2), at: items.map((q, i) => { const o = { q, x: a, w: W[i] * f }; a += o.w + free; return o; }) };
}
// 几行叠起来占满一块。weight 越大那一行越高；排不满的高匀到行间
function stack(x, rows, box, { gap, weight = () => 1, most } = {}) {
  const g = gap == null ? box.h * .06 : gap, sum = rows.reduce((v, r, i) => v + weight(r, i), 0), room = box.h - g * (rows.length - 1); let y = box.y;
  return rows.map((r, i) => { const h = room * weight(r, i) / sum, q = { ...setRow(x, r, { x: box.x, y, w: box.w, h }, { most }), y, h }; y += h + g; return q; });
}
// 照排好的写：run(字, x, 基线, 字号, 是不是数字)
function write(x, { at, f, base }, run) { at.forEach(({ q, x: a }) => q.parts.forEach(([s, k]) => { x.font = font(100); const w = x.measureText(s).width / 100 * k * f; run(s, a, base, k * f, k === 1, q); a += w + AIR * f; })); }

/* 一个跨页分两面画。side 是 'wide' 时：o.up 给了就只画那一面（原点在那一面的左上角，和各站的 wide 一样），没给就两面连着画、原点在上页左上角。
   run(哪一面 1 上 0 下)，画笔已经挪好 */
async function halves(x, { H }, side, o, run) {
  if (side !== 'wide') { await run(side === 'up' ? 1 : 0); return; }
  for (const up of o.up == null ? [1, 0] : [o.up ? 1 : 0]) { x.save(); if (o.up == null && !up) x.translate(0, H); await run(up); x.restore(); }
}

// 徽章那一面顶上「几枚」那一行多高：底下排不满的都给它
const crown = (h, H, used) => Math.min(H * .34, Math.max(H * .20, h - used));
const foot = (q, w, W) => (q.name ? Math.max(W * .084, w * .26) : 0);   // 名字占多高

// n 样东西在 w × h 里排成几格，一格高是宽的 r 倍，每格尽量大，末一行居中。回 [{x, y, w, h}]
function cells(n, box, r, gap) {
  let best = null; for (let c = 1; c <= n; c += 1) { const q = Math.ceil(n / c), w = Math.min((box.w - gap * (c - 1)) / c, (box.h - gap * (q - 1)) / q / r); if (!best || w > best.w) best = { c, q, w }; }
  if (!best) return []; const { c, q, w } = best, h = w * r, gy = q > 1 ? Math.min(gap * 2, (box.h - q * h) / (q - 1)) : 0, y0 = box.y + (box.h - q * h - (q - 1) * gy) / 2;
  return Array.from({ length: n }, (_, i) => { const j = Math.floor(i / c), m = Math.min(c, n - j * c), gx = m > 1 ? Math.min(gap * 3, (box.w - m * w) / (m - 1)) : 0; return { x: box.x + (box.w - m * w - (m - 1) * gx) / 2 + (i % c) * (w + gx), y: y0 + j * (h + gy), w, h }; });
}
/* 得到的那一跨页，每一面放什么。徽章和卡在上、奖励在下；只有一边就两面都给它：徽章一面、卡一面，只有一种就对半分；
   一共只有一样，就上页是它、下页接着写（one） */
function share(got, side) {
  const badges = got.badges || [], cards = got.cards || [], rewards = got.rewards || [], none = { badges: [], cards: [], rewards: [] }, cut = (L) => [L.slice(0, Math.ceil(L.length / 2)), L.slice(Math.ceil(L.length / 2))];
  if (side !== 'wide') return { up: { ...none, badges, cards }, down: { ...none, rewards } };
  if (badges.length && cards.length) return { up: { ...none, badges }, down: { ...none, cards } };
  const k = ['badges', 'cards', 'rewards'].find((n) => (got[n] || []).length); if (!k) return { up: none, down: none }; const [a, b] = cut(got[k]); if (!b.length) return { up: { ...none, one: [k, a[0]] }, down: { ...none, one: [k, a[0]] } }; return { up: { ...none, [k]: a }, down: { ...none, [k]: b } };
}

/* 路线卡一跨页怎么摆：图在上，结局那句在图下，题名在左下，右下角 HOLD 空着。图最多裁掉 LOSS，路线才不会被切掉；再扁再长就整张放进来，留边。
   lay(x, 图, 一句, 题名, Z, 排字的函数 (字, 宽, 高, 最大, 最多几行) → {f, L, h}) */
const LOSS = .12;
function lay(card, { W, H }, set) {
  const m = W * .032, strip = 2 * H - HOLD.h, left = W - HOLD.w - m * 1.5, one = card.title ? set(card.title, left, HOLD.h * .84, W * .062, 1) : null, name = one && (one.L.length > 1 || one.f < W * .034) ? set(card.title, left, HOLD.h * .84, W * .062, 3) : one; // 题名先求一行，小了才折
  let said = card.said ? set(card.said, W - m * 3, H * .34, W * .066, 3) : null, at = said && { ...said, x: m * 1.5, w: W - m * 3 };
  if (said && !name) { const q = set(card.said, left, HOLD.h * .92, W * .05, 3); if (q.f >= W * .036) { said = q; at = { ...q, x: m * 1.5, w: left, y: strip + (HOLD.h - m - q.h) / 2 }; } }
  const top = at && at.y == null ? strip - at.h - H * .02 : strip; if (at && at.y == null) at.y = top;
  const room = { x: m, y: m, w: W - m * 2, h: top - m - H * .035 }, r = card.image.width / card.image.height, R = room.w / room.h, w = r < R * (1 - LOSS) ? room.h * r / (1 - LOSS) : room.w, h = r > R / (1 - LOSS) ? room.w / r / (1 - LOSS) : room.h;
  return { pic: { x: room.x + (room.w - w) / 2, y: room.y + (room.h - h) / 2, w, h }, said: at, name: name && { ...name, x: m * 1.5, w: left, y: strip + (HOLD.h - m - name.h) / 2 }, hold: { x: W - HOLD.w, y: strip, w: HOLD.w, h: HOLD.h } };
}

/* n 颗骰子在 w × h 里怎么摆：一排、一列、三颗还能摆成三角，挑最大的。z 是一颗的框，中心隔开 z 的 NEAR 倍，转多少都碰不到；整个圆也不出这一块 */
const NEAR = 1.04;
function apart(n, w, h) {
  const run = (P) => { const X = P.map((p) => p[0]), Y = P.map((p) => p[1]), W = Math.max(...X) - Math.min(...X) + 1, H = Math.max(...Y) - Math.min(...Y) + 1, z = Math.min(w / W, h / H); return { z, at: P.map(([a, b]) => [(a - (Math.max(...X) + Math.min(...X)) / 2) * z, (b - (Math.max(...Y) + Math.min(...Y)) / 2) * z]) }; };
  const line = Array.from({ length: n }, (_, i) => i * NEAR), L = [run(line.map((v) => [v, 0])), run(line.map((v) => [0, v]))]; if (n === 3) L.push(run([[0, 0], [NEAR, .06], [NEAR / 2, NEAR * .92]]), run([[0, 0], [NEAR * .92, NEAR * .5], [0, NEAR]]));
  return L.reduce((a, b) => (b.z > a.z * 1.02 ? b : a));
}

module.exports = { HOLD, facts, under, rowsOf, wide, setRow, stack, write, halves, cells, share, crown, foot, lay, apart, font };
