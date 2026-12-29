/* 一件事怎么演：多少毫秒、哪一刻做什么、每一格画什么。纯函数，不碰时钟。
   单位是设计稿像素（宽 390）。数字只照 from、to，不自己加减。 */
const { hpLine, statName, KEYS } = require('../../../core/hp.js');
const HP = require('../../run-hp/size.js');
const { nova, REACH } = require('./draw.js');
const LEAD = 120, NOVA = 890;   // 先看清原来的数再换；二十道光原型 900，按 16 毫秒一格算到 896 收尾
const HOLD = { lose: 900, gain: 1500 }, BYE = 320, GAP = 300;
const CAP = { hp: 5, luck: 5, sta: 10 };
const has = k => Object.prototype.hasOwnProperty.call(CAP, k);
const int = (v, m) => Math.max(0, Math.min(m, Math.round(Number(v)) || 0));
const nameOf = (k, name) => statName(k, k === 'hp' ? { [KEYS.hp]: name } : null);

/* 一颗图形配数字（run-hp）摆在哪。right：离右边多远；top：胶囊中线往上 8.5；max 是真的上限 */
function rowBox(k, view, name, max) {
  const w = HP.width(nameOf(k, name), max || CAP[k]);
  return { x: 390 - view.right - w, y: view.top + 8.5 - HP.BOX / 2, w };
}
const around = (p, r) => [p[0] + r[0], p[1] + r[1], p[0] + r[2], p[1] + r[3]];

/* view = {H, right, top}，都是设计稿像素；skin 见 tone.js；返回 {ms, hold, last, row, marks:[{at, do, …}], paint, box, wait} */
function plan(ev, { view, skin, reduced, name, caps }) {
  const type = ev.type, look = skin.look, marks = [], P = [], still = !!reduced; let box = null;
  const cut = b => { const q = [Math.max(0, b[0]), Math.max(0, b[1]), Math.min(390, b[2]), Math.min(view.H, b[3])].map(Math.round); return q[2] > q[0] && q[3] > q[1] ? { x: q[0], y: q[1], w: q[2] - q[0], h: q[3] - q[1] } : null; };
  const spot = d => { const a = ev.at; return a && isFinite(a.x) && isFinite(a.y) ? [Number(a.x), Number(a.y)] : d; };
  const out = (ms, more) => { marks.sort((a, b) => a.at - b.at); return Object.assign({ ms: still ? 0 : ms, marks: still ? marks.map(m => Object.assign({}, m, { at: 0 })) : marks, box: still || !box ? null : cut(box), wait: P.length ? P[0].from : 0,
    paint: (c, ms2, px) => P.forEach(q => { if (ms2 >= q.from && ms2 < q.to) { c.save(); q.draw(c, (ms2 - q.from) / (q.to - q.from), px); c.restore(); } }) }, more); };

  if (type === 'nova') {
    const [x, y] = spot([195, view.H / 2]); box = around([x, y], REACH.nova); marks.push({ at: 0, do: 'feel', name: 'crit' });
    P.push({ from: 0, to: NOVA, draw: (c, t, px) => nova(c, look, t, { x, y, col: skin.nova, px }) }); return out(NOVA);
  }
  const k = has(ev.k) ? ev.k : 'hp', cap = (caps || CAP)[k] || CAP[k], to = int(ev.to, cap), from = ev.from == null ? to : int(ev.from, cap);
  const called = nameOf(k, name), last = k === 'hp' && to === 1, one = n => ({ k, n, say: type === 'gain' ? called + ' ' + to : hpLine('{hp}还剩 ' + to, called) });
  if (type === 'last') { marks.push({ at: 0, do: 'row', row: one(to) }); return out(0, { last: k === 'hp' && to > 0, hold: HOLD.lose, k }); }

  /* 数字在原位翻，裂口打开时掉心。一次变几点：一点接一点，每次快一点；已经满了：胀一下，不多给 */
  const n = Math.abs(from - to), q = n > 1 ? 1 / Math.sqrt(n) : 1, d = to < from ? -1 : 1, each = (d < 0 ? HP.LOSE : HP.GAIN) * q, feel = d < 0 ? 'crack' : 'gain';
  marks.push({ at: 0, do: 'row', row: one(from) });
  if (d < 0) marks.push({ at: 0, do: 'hit' }, { at: 0, do: 'feel', name: 'loss' });
  if (d < 0 && k === 'hp' && !still) marks.push({ at: 330, do: 'drop' });
  for (let i = 0; i < Math.max(1, n); i++) marks.push({ at: LEAD + i * each, do: 'icon', n: n ? from + d * (i + 1) : to }, { at: LEAD + i * each, do: 'feel', name: feel });
  return out(LEAD + Math.max(1, n) * each, { last, hold: HOLD[type], k });
}
module.exports = { plan, rowBox, CAP, BYE, GAP, TYPES: ['lose', 'gain', 'last', 'nova'] };
