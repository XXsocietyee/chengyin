'use strict';
// 题.json 里的一道（中性字，长短和真题一样）→ 外壳要的 kit、答案，和网页要的题。
const NAME = { spell: 'hangman', sort: 'order', match: 'match', classify: 'sorting', branch: 'story', choice: 'choice' };
const DOT = ['stardust', 'survival'];
const ids = (p, a) => a.map((label, i) => ({ id: p + (i + 1), label }));
const base = { sessionId: 's1', version: 1, attempts: 0, passed: false, finished: false, feedback: '', failureSeq: 0, mistakeCooldownSec: 0 };
/** 错开的次序：每一条都不在自己的位置上，每次都一样 */
const mix = (n) => Array.from({ length: n }, (_, i) => (i + 1) % n);
const len = (t) => Array.from(String(t || '')).length;

/** 剧情：开头 → 中间一段 → 一个结局。中间几段、结局几个都轮得到，一共走几趟 */
function trips(q) {
  if (q.k !== 'branch') return 1;
  const all = Object.values(q.s); return Math.max(all.filter((s) => !s.e).length - 1, all.filter((s) => s.e).length, 1);
}
function steps(q, v) {
  const all = Object.keys(q.s).map((id) => Object.assign({ id }, q.s[id])), mid = all.slice(1).filter((s) => !s.e), end = all.filter((s) => s.e);
  return [all[0]].concat(mid.length ? mid[v % mid.length] : [], end[v % end.length]);
}
const branch = (s) => ({ type: 'branch', sessionId: 's1', version: 1, title: s.t, body: s.b, stepId: s.id, ended: false, failureSeq: 0, options: (s.o || []).map((o, i) => ({ id: `o${i + 1}`, t: o[0] })) });

/** 选字的字块：条数和真题一样，答案放进去，放在散开的几格里 */
function pool(q) {
  const a = Array.from(q.ans), n = q.pool.length, spare = Array.from(new Set(q.pool.concat(Array.from('天地日月山水风云花木石火')))).filter((c) => !a.includes(c)), out = Array(n).fill('');
  a.forEach((c, i) => { let k = (1 + i * 3) % n; while (out[k]) k = (k + 1) % n; out[k] = c; });
  return out.map((c) => c || spare.shift());
}

function make(q, look, v = 0) {
  const o = { id: q.id, k: q.k, name: q.k === 'choice' && DOT.includes(look) ? 'choice-dot' : NAME[q.k], ok: q.ok, no: q.no, hints: q.h };
  if (q.k === 'spell') {
    const a = Array.from(q.ans), given = (q.f || []).map((c) => (c && c !== '_' ? c : ''));
    o.kit = Object.assign({}, base, { type: 'hangman', inputMode: 'pool', title: q.q, slots: a.map((c, i) => ({ i, kind: given[i] ? 'PREFILLED' : 'BLANK', ch: given[i] || '' })), pool: pool(q), solved: false, wrongFeedback: '' });
    a.forEach((c, i) => { if (given[i]) a[i] = given[i]; }); o.answer = a.join('');
  }
  if (q.k === 'sort') { const L = ids('a', q.o); o.kit = Object.assign({}, base, { type: 'sort', prompt: q.q, items: mix(L.length).map((i) => L[i]), lastOrder: [] }); o.answer = L.map((x) => x.id); }
  if (q.k === 'match') { const l = ids('l', q.o.map((x) => x[0])), r = ids('r', q.o.map((x) => x[1]).concat(q.x || [])); o.kit = Object.assign({}, base, { type: 'match', prompt: q.q, left: l, right: mix(r.length).map((i) => r[i]) }); o.answer = l.map((x, i) => [x.id, `r${i + 1}`]); }
  if (q.k === 'classify') { const b = ids('b', q.b), it = ids('i', q.o.map((x) => x[0])); o.kit = Object.assign({}, base, { type: 'classify', prompt: q.q, bins: b, items: it }); o.answer = { cats: b.map((x) => x.id), placement: Object.fromEntries(q.o.map((x, i) => [`i${i + 1}`, `b${x[1] + 1}`])) }; }
  if (q.k === 'choice') {
    o.kit = Object.assign({}, base, { type: 'qa', mode: 'pick', title: q.q, lead: q.sub || '', options: q.o.map((x, i) => ({ id: `o${i + 1}`, t: x[0] })) });
    o.right = q.o.findIndex((x) => x[1]); if (o.right < 0) { o.kit.judge = false; o.right = 0; o.wrong = -1; o.ok = q.o[0][2] || q.ok; return o; } const bad = q.o.map((x, i) => i).filter((i) => i !== o.right); // 答错挑回话最长的那一项；没有对错的题（哪一项都行）不走答错
    o.wrong = bad.reduce((a, i) => (len(q.o[i][2] || q.no) > len(q.o[a][2] || q.no) ? i : a), bad[0]); o.no = q.o[o.wrong][2] || q.no;
  }
  if (q.k === 'branch') { o.steps = steps(q, v); o.kit = branch(o.steps[0]); o.next = o.steps.slice(1).map((s) => (s.e ? { ended: true, title: '', body: s.b, options: [] } : branch(s))); }
  return o;
}
module.exports = { make, trips, steps, pool, len };
