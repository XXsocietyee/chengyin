// 这一屏的颜色：三样的字色、亮纸不亮纸、把手上的箭头。亮纸是哪几张照网页量到的（stage.js 的 data-tone）
const tone = require('../../run-open/engine/tone.js');
const { KS, TINT, css } = require('./solid.js');
const LIGHT = { stardust: ['white'], paper: ['red', 'yellow', 'blue', 'white'], survival: ['white'], cyber: [] };
function dress(look, pal) {
  const s = tone.skin(look, pal), light = LIGHT[s.look].includes(s.pal), T = TINT[light ? 'light' : 'dark'], hex = c => c.replace('#', '%23');
  const own = Object.keys(T).map(k => `--rp-${k}:${T[k][light ? 0 : 1]}`).join(';');
  const hands = `background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 44 76' fill='none' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M11 33.5l-4 4.5 4 4.5M33 33.5l4 4.5-4 4.5' stroke='${hex(s.ink)}' stroke-width='2.6' stroke-opacity='.75'/%3E%3Cpath d='M20 32v12M24 32v12' stroke='${hex(s.bg)}' stroke-width='1.6' stroke-opacity='.55'/%3E%3C/svg%3E")`;
  return { light, hands, pics: KS.reduce((a, k) => { a[k] = css(k, s.look, light); return a; }, {}), vars: tone.vars(look, pal) + ';' + own };
}
module.exports = { dress, LIGHT };
