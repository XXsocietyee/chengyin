'use strict';
// 假判题器：按和 backend 说好的字段回逐项结果，只给自测和 demo 用，不进小程序包。
// judge(kit, detail, key) → 新的 kit。key 是答案，按题：
//   qa pick {id} · qa type / hangman {chars:{格号:字}} · sort {order:[id]} · match {pairs:{左id:右id}} · classify {placement:{条id:箱id}}
const list = (v) => (Array.isArray(v) ? v : []);

function wrongOf(kit, d, key) {
  if (kit.type === 'match') return list(d.pairs).filter(([l, r]) => key.pairs[l] !== r).map(([l]) => l);
  if (kit.type === 'sort') return list(d.order).filter((id, k, o) => k && key.order.indexOf(id) !== key.order.indexOf(o[k - 1]) + 1);
  if (kit.type === 'classify') {
    const done = d.step ? kit.bins.slice(0, kit.bins.findIndex((b) => b.id === d.step) + 1).map((b) => b.id) : null;
    const bad = kit.items.find((x) => (d.placement[x.id] ? d.placement[x.id] !== key.placement[x.id] : !done || done.indexOf(key.placement[x.id]) >= 0));
    return bad ? [bad.id] : [];
  }
  if (kit.type === 'hangman') return Object.keys(d.slots).filter((i) => d.slots[i] !== key.chars[i]);
  if (d.mode === 'type') return Array.from(d.input).map((c, i) => (c === key.chars[i] ? '' : String(i))).filter(Boolean);
  return [];
}

function judge(kit, detail, key) {
  const wrong = wrongOf(kit, detail, key), ok = detail.mode === 'pick' ? detail.optionId === key.id : !wrong.length;
  const seq = ((kit.judged && kit.judged.seq) || 0) + 1, all = ok && !detail.step, next = Object.assign({}, kit, { judged: { seq, ok, wrong } });
  if (!ok) next.attempts = (Number(kit.attempts) || 0) + 1;
  if (all) next[kit.type === 'hangman' ? 'solved' : 'passed'] = true;
  if (detail.mode === 'pick') next.lastOptionId = detail.optionId;
  return next;
}

module.exports = { judge };
