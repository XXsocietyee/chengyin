// 手按上骰子（或者摇起来了）的那一刻：run-duel 喊一声，run-open 那两行大字马上退。两个组件同时在场，走这里不用总控转。
const fns = new Set();
module.exports = { on(fn) { fns.add(fn); return () => fns.delete(fn); }, fire() { [...fns].forEach(f => f()); } };
