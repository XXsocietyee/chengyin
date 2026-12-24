// 三项数值，背包和「我的状态」共用。只抄服务器的，分点以前是空的
const KEYS = { hp: ['hp', '生命值'], sta: ['stamina', '体力'], luck: ['luck', '幸运值'] };
const nameOf = (k, names) => (names || {})[KEYS[k][0]] || KEYS[k][1];
const statRows = (run, names) => (run && run.stat ? Object.keys(KEYS).map((k) => ({
  key: KEYS[k][0], name: nameOf(k, names), value: run.stat[k], max: run.caps[k], zero: run.zero.includes(k),
})) : []);
module.exports = { statRows, nameOf };
