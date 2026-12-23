// 替身，和 M7-f 的 panel-items/stat.js 同签名。那边合进来后 index.js 改引用，删这个文件
const KEYS = { hp: ['hp', '生命值'], sta: ['stamina', '体力'], luck: ['luck', '幸运值'] };
const nameOf = (k, names) => (names || {})[KEYS[k][0]] || KEYS[k][1];
const statRows = (run, names) => (run && run.stat ? Object.keys(KEYS).map((k) => ({
  key: KEYS[k][0], name: nameOf(k, names), value: run.stat[k], max: run.caps[k], zero: run.zero.includes(k),
})) : []);
module.exports = { statRows, nameOf };
