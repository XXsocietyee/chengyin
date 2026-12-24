/* 底下的问话怎么排：一次一行，最多 MOST 句，不横滑。放得下的先出（跟当下有关的在前）；问过的那一句换成还没问的，别的不动，所以每一句都轮得到。
   pack([{id, q}] 问得少的在前, {w 一行多宽, px 字多大, rows 几行, old 眼下排着的, out 刚问过的 id, n 每句问过几次}) → [[{id, q}…], …] */
const { width } = require('../../core/measure.js'), PAD = 14, GAP = 8, CHAT = 'chat', MOST = 3;   // CHAT：「说点别的」那一格，不进轮换，一直占着末一行的末尾
const wide = (q, px) => Math.ceil(width(q.q, px, 500)) + PAD * 2 + 2, room = (r, w, px) => w - r.reduce((s, q) => s + wide(q, px) + GAP, 0);
function fresh(list, { w, px, rows }) { const R = Array.from({ length: rows }, () => []); const c = list.find(q => q.id === CHAT); const Z = R[rows - 1]; if (c) Z.push(c); list.forEach(q => { if (q === c) return; const r = R.find(r => r.length < MOST && room(r, w, px) >= wide(q, px)); if (r) r.push(q); }); if (c) Z.push(Z.shift()); return R.filter(r => r.length); }
function pack(list, o) {
  const { w, px, old, out, n = {} } = o; if (!old) return fresh(list, o); const i = old.findIndex(r => r.some(q => q.id === out)); if (i < 0) return old;
  const r = old[i].filter(q => q.id !== out), rest = list.filter(q => q.id !== out && !old.some(r => r.some(z => z.id === q.id))), few = rest.length && (n[rest[0].id] || 0); if (!rest.length || few >= (n[out] || 0)) return old;
  const q = rest.find(q => (n[q.id] || 0) === few && room(r, w, px) >= wide(q, px)); if (!q) return fresh(list, o); /* 剩下的都太长，换不进这个空：整个重排，没问过的先放 */ return old.map((r, k) => (k === i ? r.map(z => (z.id === out ? q : z)) : r));
}
module.exports = { pack, wide, PAD, GAP, CHAT, MOST };
