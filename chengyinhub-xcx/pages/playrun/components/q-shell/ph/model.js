'use strict';
// 占位题：八种题都能点着做完，没有动作。真的题组件并进来以前拿它跑外壳。
function rowsOf(d) {
  const k = d.kind;
  if (k === 'spell') return d.pool.map((c, i) => ({ id: 'p' + i, label: c }));
  if (k === 'match') return d.left.map((x) => ({ id: 'l' + x.id, label: x.label })).concat(d.right.map((x) => ({ id: 'r' + x.id, label: x.label, alt: true })));
  if (k === 'sorting') return d.bins.map((x) => ({ id: 'b' + x.id, label: x.label, alt: true })).concat(d.items.map((x) => ({ id: 'i' + x.id, label: x.label })));
  return (d.options || d.items || []).map((x) => ({ id: x.id, label: x.label || x.alt }));
}
const fresh = () => ({ picks: {}, used: [], order: [], pairs: [], hand: '', placement: {} });
/** 点一下 → {s 新状态, answer 做完了就有, n, total} */
function tap(d, s0, i) {
  const s = JSON.parse(JSON.stringify(s0)), id = rowsOf(d)[i] && rowsOf(d)[i].id; if (id == null) return { s };
  if (d.options) return { s, answer: { index: i }, n: 1, total: 1 };
  if (d.kind === 'spell') {
    const open = d.slots.filter((x) => x.kind !== 'SEPARATOR' && x.kind !== 'PREFILLED');
    if (s.used.indexOf(i) >= 0) { const at = Object.keys(s.picks)[s.used.indexOf(i)]; delete s.picks[at]; s.used = s.used.filter((x) => x !== i); return { s, n: s.used.length, total: open.length }; }
    const to = open.find((x) => s.picks[x.i] == null && x.kind !== 'FILLED'); if (!to) return { s };
    s.picks[to.i] = d.pool[i]; s.used.push(i); const n = s.used.length, total = open.filter((x) => x.kind !== 'FILLED').length;
    return { s, n, total, answer: n === total ? { picks: s.picks } : null };
  }
  if (d.kind === 'order') { s.order = s.order.indexOf(id) >= 0 ? s.order.filter((x) => x !== id) : s.order.concat(id); const n = s.order.length; return { s, n, total: d.items.length, answer: n === d.items.length ? { order: s.order } : null }; }
  if (d.kind === 'match') {
    if (id[0] === 'l') { s.hand = id.slice(1); s.pairs = s.pairs.filter((p) => p[0] !== s.hand); return { s }; }
    if (!s.hand) return { s }; s.pairs = s.pairs.filter((p) => p[1] !== id.slice(1)).concat([[s.hand, id.slice(1)]]); s.hand = '';
    return { s, n: s.pairs.length, total: d.left.length, answer: d.step || s.pairs.length === d.left.length ? { pairs: s.pairs } : null };
  }
  if (id[0] === 'i') { s.hand = s.hand === id.slice(1) ? '' : id.slice(1); return { s }; }
  if (!s.hand) return { s }; s.placement[s.hand] = id.slice(1); s.hand = '';
  const n = Object.keys(s.placement).length, full = n === d.items.length;
  return { s, n, total: d.items.length, answer: full ? (d.step ? round(d, s) : { placement: s.placement }) : null };
}
/** 逐项判的分类：全摆好以后，一轮一轮往外交；这一轮是还没判过的第一个箱 */
function round(d, s) {
  const done = d.done.placement, left = d.items.filter((x) => !done[x.id]).map((x) => x.id), had = Object.keys(done).map((k) => done[k]), bin = d.bins.map((b) => b.id).find((b) => had.indexOf(b) < 0);
  return left.length && bin ? { bin, rows: left, in: left.filter((id) => s.placement[id] === bin) } : null;
}
const picked = (d, s, r, i) => s.used.indexOf(i) >= 0 || s.order.indexOf(r.id) >= 0 || s.hand === r.id.slice(1) && 'li'.indexOf(r.id[0]) >= 0 || s.pairs.some((p) => 'l' + p[0] === r.id || 'r' + p[1] === r.id) || !!s.placement[r.id.slice(1)] && r.id[0] === 'i';
/** 错了：连线只松开错的那条，其余留着；别的题全放开重来 */
function wrong(d, s, bad) { if (d.kind !== 'match' || !bad) return fresh(); const o = JSON.parse(JSON.stringify(s)); o.pairs = o.pairs.filter((p) => bad.indexOf(p[0]) < 0); return o; }
module.exports = { round, rowsOf, fresh, tap, picked, wrong };
