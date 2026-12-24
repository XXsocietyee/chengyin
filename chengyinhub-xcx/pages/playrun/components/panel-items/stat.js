// 三项数值，背包和「我的状态」共用。只抄服务器的，分点以前是空的
const { hpLine, statName: nameOf, KEYS } = require('../../core/hp.js');
const statRows = (run, names) => (run && run.stat ? Object.keys(KEYS).map((k) => ({
  key: KEYS[k], name: nameOf(k, names), value: run.stat[k], max: run.caps[k], zero: run.zero.includes(k),
})) : []);
module.exports = { statRows, nameOf, hpLine };
