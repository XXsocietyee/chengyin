'use strict';
// 编辑页试玩的逐项判：连线、分类、排序、选字做一步判一步。判法照合同 contract/dice-run/rules.js,单测逐步对拍。
// 主线(q-try)和支线(run-try 的 fake.js)都用这一份。答案只在作者自己手机上,纯函数,不碰 wx。
// q = {kind, config}:config 是 advancedConfigJson 里同名那一段。

const str = (v) => (v == null ? '' : String(v));
const arr = (v) => (Array.isArray(v) ? v : []);
const bad = (on) => { if (on) { const e = new Error('DR_BAD_REQUEST'); e.code = 'DR_BAD_REQUEST'; throw e; } };
const fold = (c, q) => { const k = str(c).normalize('NFKC'); return q.config.caseSensitive === true ? k : k.toLowerCase(); };
const sameIds = (a, b) => Array.isArray(a) && a.length === b.length && new Set(a).size === b.length && a.every((x) => b.indexOf(x) >= 0);

const letters = (v) => Array.from(str(v)).filter((c) => /[\p{L}\p{Nd}]/u.test(c));
/** 选字算对的每一种写法,一格一个字。打字题几个答案用顿号逗号分号隔开,标点空格不占格;猜词的间隔符占格,写成什么都行 */
function answers(c, typed) {
  const more = arr(c.aliases).map(letters);
  if (c.answer == null) return str(c.answerText).split(/[、,，;；]/).map(letters).concat(more).filter((a) => a.length);
  const cells = Array.from(str(c.answer)), open = letters(c.answer).length;
  return [letters(c.answer)].concat(more).filter((a) => a.length === open).map((a) => { let n = 0; return cells.map((ch, i) => (letters(ch).length ? a[n++] : typed[i])); });
}

/** 每种:(q, done, payload, judge) → {bad:[错在哪], solved};对了的写进 done */
const JUDGE = {
  match(q, done, p) {
    const pairs = q.config.pairs, l = arr(p.pair)[0], k = arr(p.pair)[1], spare = arr(q.config.right).concat(arr(q.config.extra));
    bad(!pairs.some((a) => a[0] === l) || (!pairs.some((a) => a[1] === k) && !spare.some((x) => x.id === k)) || done.pairs.some((a) => a[0] === l || a[1] === k));
    if (!pairs.some((a) => a[0] === l && a[1] === k)) return { bad: [l, k] };
    done.pairs.push([l, k]);
    return { bad: [], solved: done.pairs.length === pairs.length };
  },
  sorting(q, done, p, j) {
    const cats = q.config.bins.map((b) => b.id), answer = q.config.answer, left = q.config.items.map((x) => x.id).filter((i) => !done.placement[i]), n = j.round || 0;
    bad(p.cat !== cats[n] || !sameIds(p.rows, left) || !Array.isArray(p.in) || p.in.some((i) => left.indexOf(i) < 0));
    const x = p.rows.find((i) => (answer[i] === cats[n]) !== (p.in.indexOf(i) >= 0));
    if (x !== undefined) return { bad: [x] };
    p.in.forEach((i) => { done.placement[i] = cats[n]; });
    j.round = n + 1;
    const last = n === cats.length - 2;
    if (last) p.rows.forEach((i) => { if (!done.placement[i]) done.placement[i] = cats[n + 1]; });
    return { bad: [], solved: last };
  },
  order(q, done, p) {
    const a = q.config.answerOrder;
    bad(!sameIds(p.order, a));
    const x = p.order.filter((i, k) => k && a.indexOf(i) !== a.indexOf(p.order[k - 1]) + 1);
    if (x.length) {
      const text = str(q.config.word).trim(), at = {};   // 填了大词的,排错以后给一眼:每一截头一条该在第几
      [p.order[0]].concat(x).forEach((i) => { at[i] = a.indexOf(i); });
      return text ? { bad: x, peek: { text, at } } : { bad: x };
    }
    done.order = p.order.slice();
    return { bad: [], solved: true };
  },
  spell(q, done, p) {
    const t = Array.from(str(p.text)), miss = (a) => t.map((ch, i) => (fold(ch, q) === fold(a[i], q) ? -1 : i)).filter((i) => i >= 0);
    const all = answers(q.config, t).filter((a) => a.length === t.length).map(miss);
    bad(!all.length);
    const x = all.reduce((a, b) => (b.length < a.length ? b : a));   // 几个写法都算对的,按差得最少的那个说错在哪
    if (x.length) return { bad: x };
    done.text = p.text;
    return { bad: [], solved: true };
  },
};
const EMPTY = { match: () => ({ pairs: [] }), sorting: () => ({ placement: {} }), order: () => ({ order: [] }), spell: () => ({ text: '' }) };

/** 判一步 → 新的一份 judge(合同第 9 节)。不会改传进来的;已经全对的再问一次,原样还回去 */
function check(q, judge, stop, payload) {
  const j = judge ? JSON.parse(JSON.stringify(judge)) : { stop, kind: q.kind, seq: 0, result: '', bad: [], done: EMPTY[q.kind]() };
  if (j.result === 'solved') return j;
  const v = JUDGE[q.kind](q, j.done, payload || {}, j);
  delete j.peek;
  return Object.assign(j, v.peek ? { peek: v.peek } : {}, { seq: j.seq + 1, bad: v.bad, result: v.bad.length ? 'wrong' : v.solved ? 'solved' : 'step' });
}

module.exports = { JUDGE, EMPTY, check };
