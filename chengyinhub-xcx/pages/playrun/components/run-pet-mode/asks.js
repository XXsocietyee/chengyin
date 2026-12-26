/* 底下的问话怎么排：一次一行，最多 MOST 句，不横滑。放得下的先出（跟当下有关的在前）；问过的那一句换成还没问的，别的不动，所以每一句都轮得到。
   pack([{id, q}] 问得少的在前, {w 一行多宽, px 字多大, rows 几行, old 眼下排着的, out 刚问过的 id, n 每句问过几次}) → [[{id, q}…], …] */
const { width } = require('../../core/measure.js'), PAD = 14, GAP = 8, CHAT = 'chat', MOST = 3;   // CHAT：「说点别的」那一格，不进轮换，一直占着末一行的末尾
const wide = (q, px) => Math.ceil(width(q.q, px, 500)) + PAD * 2 + 2;
function pack(list, { w, px, rows, old, out, n = {} }) {
  // 同一行能否放下，首次排和替换都按同一个间隔算。
  const fits = (row, q) => row.reduce((sum, x) => sum + wide(x, px) + GAP, wide(q, px)) <= w;
  if (old) {
    const row = old.find(r => r.some(q => q.id === out));
    if (!row) return old;
    const rest = list.filter(q => !old.some(r => r.some(z => z.id === q.id)));
    const count = q => n[q.id] || 0;
    if (!rest.length || count(rest[0]) >= (n[out] || 0)) return old;
    const keep = row.filter(q => q.id !== out);
    const next = rest.find(q => count(q) === count(rest[0]) && fits(keep, q));
    if (next) return old.map(r => r.map(q => q.id === out ? next : q));
    // 剩下的都太长，换不进这个空：整个重排，没问过的先放。
  }
  const result = Array.from({ length: rows }, () => []);
  const chat = list.find(q => q.id === CHAT), last = result[rows - 1];
  if (chat) last.push(chat);
  for (const q of list) {
    if (q === chat) continue;
    const row = result.find(r => r.length < MOST && fits(r, q));
    if (row) row.push(q);
  }
  if (chat) last.push(last.shift());
  return result.filter(r => r.length);
}
module.exports = { pack, wide, PAD, GAP, CHAT, MOST };
