// 颜色只从 skins/ 来，这里只补一样 skins/ 还没有的：天空色
const { skin, skinVars } = require('../../../skins/index.js');
/* 把手外面那一圈，用天空的颜色。值是网页 --sky 读到的，skins/ 里还没有这一样 */
const SKY = {
  stardust: { default: '#0e0e0f', red: '#2d1217', yellow: '#2d260d', blue: '#121d19', white: '#edeef0' }, /* ds-ok 原型的天空色 */
  paper: { default: '#252421', red: '#ede5d5', yellow: '#dccaa5', blue: '#cfb289', white: '#eae6de' }, /* ds-ok 原型的天空色 */
  survival: { default: '#2a3348', red: '#7d8d9f', yellow: '#47699c', blue: '#a7b1be', white: '#b3b2aa' }, /* ds-ok 原型的天空色 */
  cyber: { default: '#07070b', red: '#171527', yellow: '#140d0d', blue: '#0f1319', white: '#0c1018' }, /* ds-ok 原型的天空色 */
};
/* 末世黄、红、蓝三种天色偏亮，下面那几行字背后压一层暗，压到小字也有 4.5 倍。和网页 proto/run/src/stage.js 的 LOW 是同一张表 */
const LOW = { survival: { yellow: 0.28, red: 0.1, blue: 0.08 } }, low = (look, pal) => (LOW[look] || {})[pal] || 0;
const vars = (look, pal) => { const s = skin(look, pal); return `${skinVars(look, pal)};--ro-sky:${SKY[s.look][s.pal]};--ro-low:rgba(8,14,24,${low(s.look, s.pal)})`; }; /* ds-ok 压暗 */
module.exports = { skin, vars, SKY, low };
