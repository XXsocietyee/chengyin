/* 一件事怎么演：多少毫秒、哪一刻做什么、每一格画什么。纯函数，不碰时钟。
   单位是设计稿像素（宽 390）。数字只照 from、to，不自己加减。 */
const { back } = require('./tone.js');
const { hpName, hpLine } = require('../../../core/hp.js');
const HP = require('../../run-hp/size.js');
const { MAT, nova, solid, REACH, io } = require('./draw.js');
/* 得星：碎的 .62 倍倒着放，再飞回去 280，和原型一样。HP 先看清原来的数 LEAD，再换 */
const LEAD = 120, BREAK = { stardust: 1150, paper: 1500, survival: 1500, cyber: 1400 }, HOME = 280, JOIN = .62, NOVA = 890;   // 二十道光原型 900，按 16 毫秒一格算到 896 收尾
const HOLD = { lose: 900, gain: 1500 }, BYE = 320, GAP = 300;
const CAP = { hp: 5, luck: 5, sta: 10 }, BIG = 5, SX = 230, DROP = 79, NAME = { luck: '幸运', sta: '体力' };
const has = k => Object.prototype.hasOwnProperty.call(CAP, k);
const int = (v, m) => Math.max(0, Math.min(m, Math.round(Number(v)) || 0));

/* 一排图标摆在哪。right：离右边多远；top：顶边。HP 只有一颗心配数字（run-hp），max 是真的上限 */
function rowBox(k, view, name, max) {
  if (k === 'hp') { const w = HP.width(hpName(null, name), max || CAP.hp), x = 390 - view.right - w, y = view.top + 8.5 - HP.BOX / 2; return { size: HP.BOX, x, y, w }; }
  const n = CAP[k], size = n > 5 ? 12 : 17, gap = n > 5 ? 3 : 4, w = n * size + (n - 1) * gap, x = 390 - view.right - w;
  return { n, size, gap, x, y: view.top, w, at: i => [x + i * (size + gap) + size / 2, view.top + size / 2], s: size / 24 };
}
const join = (a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];
const around = (p, r) => [p[0] + r[0], p[1] + r[1], p[0] + r[2], p[1] + r[3]];

/* view = {H, right, top}，都是设计稿像素；skin 见 tone.js；返回 {ms, hold, last, row, marks:[{at, do, …}], paint, box, wait} */
function plan(ev, { view, skin, reduced, name, max }) {
  const type = ev.type, look = skin.look, marks = [], P = [], still = !!reduced; let box = null;
  const cut = b => { const q = [Math.max(0, b[0]), Math.max(0, b[1]), Math.min(390, b[2]), Math.min(view.H, b[3])].map(Math.round); return q[2] > q[0] && q[3] > q[1] ? { x: q[0], y: q[1], w: q[2] - q[0], h: q[3] - q[1] } : null; };
  const spot = d => { const a = ev.at; return a && isFinite(a.x) && isFinite(a.y) ? [Number(a.x), Number(a.y)] : d; };
  const out = (ms, more) => { marks.sort((a, b) => a.at - b.at); return Object.assign({ ms: still ? 0 : ms, marks: still ? marks.map(m => Object.assign({}, m, { at: 0 })) : marks, box: still || !box ? null : cut(box), wait: P.length ? P[0].from : 0,
    paint: (c, ms2, px) => P.forEach(q => { if (ms2 >= q.from && ms2 < q.to) { c.save(); q.draw(c, (ms2 - q.from) / (q.to - q.from), px); c.restore(); } }) }, more); };

  if (type === 'nova') {
    const [x, y] = spot([195, view.H / 2]); box = around([x, y], REACH.nova); marks.push({ at: 0, do: 'feel', name: 'crit' });
    P.push({ from: 0, to: NOVA, draw: (c, t, px) => nova(c, look, t, { x, y, col: skin.nova, px }) }); return out(NOVA);
  }
  const k = has(ev.k) ? ev.k : 'hp', cap = (k === 'hp' && max) || CAP[k], to = int(ev.to, cap), from = ev.from == null ? to : int(ev.from, cap), R = rowBox(k, view, name, max), col = skin[k];
  const called = NAME[k] || hpName(null, name), last = k === 'hp' && to === 1, one = n => ({ k, n, say: type === 'gain' ? called + ' ' + to : hpLine('{hp}还剩 ' + to, called) });
  if (type === 'last') { marks.push({ at: 0, do: 'row', row: one(to) }); return out(0, { last: k === 'hp' && to > 0, hold: HOLD.lose, k }); }

  const paint = (c, t, x, y, px) => MAT[look](c, k, t, Object.assign({ x, y, s: BIG, px }, skin, { col, back: back(col) })), reach = REACH[look], tail = { last, hold: HOLD[type], k };
  const n = Math.abs(from - to), q = n > 1 ? 1 / Math.sqrt(n) : 1; let T = 0;   // 一次变几颗：一颗接一颗，每颗快一点
  marks.push({ at: 0, do: 'row', row: one(from) });
  /* HP：掉的、补的都由那一颗心自己演（run-hp），这里只定哪一刻换数。没有第二颗心，没有散点 */
  if (type === 'lose' || k === 'hp') {
    const d = to < from ? -1 : 1, each = d < 0 ? HP.LOSE : HP.GAIN, name = d < 0 ? 'crack' : 'gain';
    if (d < 0) marks.push({ at: 0, do: 'hit' }, { at: 0, do: 'feel', name: 'loss' });
    if (!n) marks.push({ at: 0, do: 'icon', n: to, pop: to - 1 }, { at: 0, do: 'feel', name });
    for (let i = 1; i <= n; i++) marks.push({ at: LEAD + (i - 1) * each * q, do: 'icon', n: from + d * i, pop: d > 0 ? from + i - 1 : undefined }, { at: LEAD + (i - 1) * each * q, do: 'feel', name });
    return out(LEAD + Math.max(1, n) * each * q, tail);
  }
  /* 得到：同一种材料倒着放，拼好了落回那一排 */
  const [X, Y] = spot([SX, view.top + DROP]), mk = BREAK[look] * JOIN * q, up = to > from;
  if (!up) { marks.push({ at: 0, do: 'icon', n: to, pop: to - 1 }, { at: 0, do: 'feel', name: 'gain' }); return out(340, Object.assign({}, tail, { hold: HOLD.gain - 340 })); }   // 已经满了：跳一下，不多给；网页从跳的那一下就开始数 1500
  for (let i = from; i < to; i++) {
    const [x1, y1] = R.at(i), a = T, b = a + mk; T = b + HOME * q;
    P.push({ from: a, to: b, draw: (c, t, px) => paint(c, 1 - io(t), X, Y, px) }, { from: b, to: T, draw: (c, t) => { const u = io(t); solid(c, k, X + (x1 - X) * u, Y + (y1 - Y) * u, BIG + (R.s - BIG) * u, col); } });
    marks.push({ at: T, do: 'icon', n: i + 1, pop: i }, { at: T, do: 'feel', name: 'gain' });
    const e = join(around([x1, y1], [-14, -14, 14, 14]), around([X, Y], reach)); box = box ? join(box, e) : e;
  }
  return out(T, tail);
}
module.exports = { plan, rowBox, CAP, NAME, BYE, GAP, TYPES: ['lose', 'gain', 'last', 'nova'] };
