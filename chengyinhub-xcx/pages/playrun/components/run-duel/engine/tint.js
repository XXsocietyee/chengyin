/* 底座的配色 → 这里要用的几种：字、底、按钮，和平面小骰子平常 / 过了 / 没过的四笔颜色。
   过了变绿、没过变红；骰子本身就红就绿、或者看不清，就翻成白的再变。照原型 skin.js 的 res、vars。 */
'use strict';
const { skin, lum, contrast, mix, rgb } = require('../../../skins/index.js');
const hue = c => { const [r, g, b] = rgb(c), m = Math.max(r, g, b), n = Math.min(r, g, b); return m - n > 40 ? (r === m ? 'r' : g === m ? 'g' : 'b') : ''; };
const facet = k => { const light = lum(k[0]) > 0.55; return [k[0], mix(k[0], light ? '#8891a3' : '#ffffff', light ? 0.18 : 0.16), k[1], light && lum(k[2]) > 0.55 ? '#8d95a6' : k[2]]; };
function tint(look, pal) {
  const s = skin(look, pal), k = s.die;
  const res = ok => { const c = ok ? s.good : s.bad, b = (contrast(k[0], c) < 2.6 && lum(k[0]) < 0.7) || hue(k[0]) === (ok ? 'g' : 'r') ? '#f3f1ed' : k[0]; return facet([b, lum(b) > 0.4 ? (ok ? '#12883b' : '#e0251b') : c, mix(b, c, 0.55)]); };
  const o = { ink: s.ink, bg: s.bg, popc: s.popc, acc: s.acc };
  [['d', facet(k)], ['dy', res(true)], ['dx', res(false)]].forEach(([n, v]) => { o[n + '1'] = v[0]; o[n + '2'] = v[1]; o[n + 'n'] = v[2]; o[n + 'e'] = v[3]; });
  return o;
}
/* 平面的骰子没有刻痕，数字和底子太近就换成深的或白的 */
const readable = (bg, c) => (contrast(bg, c) >= 3 ? c : lum(bg) > 0.3 ? '#2b3040' : '#ffffff');
module.exports = { tint, readable, contrast };
