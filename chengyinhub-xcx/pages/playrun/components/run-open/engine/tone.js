// 颜色只从 skins/ 来，这里只加一层「字底下的渐变」：末世红、黄、蓝三种天色偏亮，不垫小字看不清。
const { skin, skinVars, rgb } = require('../../../skins/index.js');
const VEIL = { red: 0.3, yellow: 0.42, blue: 0.3 };
const veilOf = (look, pal) => { const s = skin(look, pal), a = s.look === 'survival' && VEIL[s.pal]; return a ? rgb(s.bg).concat(a) : null; };
function veil(look, pal) {
  const v = veilOf(look, pal); if (!v) return '';
  const c = v.join(',');
  return `background:linear-gradient(rgba(${v[0]},${v[1]},${v[2]},0),rgba(${c}) 28%,rgba(${c}))`;
}
/* 把手外面那一圈，用天空的颜色。值是网页 --sky 读到的，skins/ 里还没有这一样 */
const SKY = {
  stardust: { default: '#0e0e0f', red: '#2d1217', yellow: '#2d260d', blue: '#121d19', white: '#edeef0' }, /* ds-ok 原型的天空色 */
  paper: { default: '#252421', red: '#ede5d5', yellow: '#dccaa5', blue: '#cfb289', white: '#eae6de' }, /* ds-ok 原型的天空色 */
  survival: { default: '#2a3348', red: '#7d8d9f', yellow: '#47699c', blue: '#a7b1be', white: '#b3b2aa' }, /* ds-ok 原型的天空色 */
  cyber: { default: '#07070b', red: '#171527', yellow: '#140d0d', blue: '#0f1319', white: '#0c1018' }, /* ds-ok 原型的天空色 */
};
const vars = (look, pal) => { const s = skin(look, pal); return `${skinVars(look, pal)};--ro-sky:${SKY[s.look][s.pal]}`; };
module.exports = { skin, vars, SKY, veil, veilOf };
