// 颜色只从 skins/ 来，这里只加一层「字底下的渐变」：末世红、黄、蓝三种天色偏亮，不垫小字看不清。
const { skin, skinVars, rgb } = require('../../../skins/index.js');
const VEIL = { red: 0.3, yellow: 0.42, blue: 0.3 };
const veilOf = (look, pal) => { const s = skin(look, pal), a = s.look === 'survival' && VEIL[s.pal]; return a ? rgb(s.bg).concat(a) : null; };
function veil(look, pal) {
  const v = veilOf(look, pal); if (!v) return '';
  const c = v.join(',');
  return `background:linear-gradient(rgba(${v[0]},${v[1]},${v[2]},0),rgba(${c}) 28%,rgba(${c}))`;
}
module.exports = { skin, vars: skinVars, veil, veilOf };
