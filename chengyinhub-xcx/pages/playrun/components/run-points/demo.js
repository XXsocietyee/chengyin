// 单独跑用的假数据：每个状态一份。点数只在这里造。
const { run } = require('../run-open/demo.js');
const STATES = {
  '分 14': { run: run({ n: 14 }) },
  '补到 6': { run: run({ n: 3, ok: false }) },
  '分 20': { run: run({ n: 20 }) },
  '分 11': { run: run({ n: 11 }) },
  交上去了: { run: run({ n: 14, phase: 'PLAY', ver: 2, stat: { hp: 4, sta: 6, luck: 4 } }) },
};
module.exports = { run, STATES };
