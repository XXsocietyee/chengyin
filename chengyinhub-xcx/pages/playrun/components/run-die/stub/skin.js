/* 骰子配色的替身（底座的 skins/ 到了以后换掉，只改这一处）。照搬原型 skin.js，另带地面的影子色（play3d.js GROUND）。 */
const T = {
  stardust: {default: ['#e6e9ef', '#ffffff', '#ffffff'], blue: ['#1f6a5a', '#e6fff6', '#9fe3cf'], red: ['#b3322b', '#ffeadf', '#ffb9a4'], yellow: ['#e2ad35', '#2b1d05', '#fff0bf'], white: ['#1b1c21', '#ffffff', '#8a8f9c'], xmas: ['#a81f2b', '#ffe3a1', '#ffd27a']},
  paper: {white: ['#26231f', '#f4ecdb', '#a59a86'], red: ['#b23a2a', '#fff1dc', '#ffc7ae'], yellow: ['#f6ebcf', '#5a2c16', '#a9824f'], blue: ['#27405f', '#f3e7cd', '#a9bcd2'], default: ['#17130f', '#e4b850', '#b98f35']},
  survival: {yellow: ['#c98f45', '#23170a', '#ffe0ad'], blue: ['#27475f', '#eef8ff', '#9cc3dc'], default: ['#373c43', '#ffd54a', '#98a1ab'], red: ['#9a4a28', '#ffe6c9', '#e9a37b'], white: ['#a3a9ac', '#14181a', '#e8ecee']},
  cyber: {white: ['#f4f5f8', '#e6256b', '#ff8fb8'], blue: ['#16263c', '#86d8ff', '#4aa8e0'], red: ['#331628', '#ff9dba', '#ff5f8f'], yellow: ['#35200f', '#ffbe57', '#ff8a3c'], default: ['#12151d', '#ff7bcb', '#5fe3ff']}
};
const rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), lum = c => { const q = rgb(c).map(v => { v /= 255; return v <= .04 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * q[0] + .7152 * q[1] + .0722 * q[2]; }, con = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); }, mx = (a, b, t) => '#' + rgb(a).map((v, i) => Math.round(v + (rgb(b)[i] - v) * t).toString(16).padStart(2, '0')).join('');
const LOOK = {stardust: [0, '#cfe0ff'], paper: [1, '#ffb45c'], survival: [2, '#ff7a2a'], cyber: [3, '#7fe6ff']}, GOLD = '#ffc233', GREEN = {0: '#3dff86', 1: '#6fe07a', 2: '#4dff8a', 3: '#35ff9a'}, REDS = {0: '#ff4a3d', 1: '#ff5238', 2: '#ff3a22', 3: '#ff3b52'};
const LUCK = [['#b98a7c', '#d28d6c', '#ea9358', '#ff9c4a', '#ffd257'], ['#b0826a', '#c9835a', '#e0854a', '#f58c42', '#f0bd4a'], ['#b27f6c', '#cf7f58', '#ea8044', '#ff8636', '#ffbe32'], ['#b88492', '#d8867e', '#f28a66', '#ff9552', '#ffc926']], LGLOW = ['#ffd766', '#ffc64a', '#ffb325', '#ffcb2e'];
/* t：地面种类 0 纸 1 石板 2 雪 3 太空；sh：影子色；so、lt：影子和漏光各多重；sky 只给 demo 和截图铺底 */
const GROUND = {paper: {t: 0, sh: '#4a3110', so: .62, lt: .55, sky: '#d3be93', g1: '#e9dcbb', g2: '#c9b384'}, cyber: {t: 1, sh: '#000000', so: .8, lt: 0, sky: '#0c0f15', g1: '#262c37', g2: '#0b0e14'}, survival: {t: 2, sh: '#2c4664', so: .62, lt: 0, sky: '#6f88a3', g1: '#f1f6fa', g2: '#b4c6d7'}, stardust: {t: 3, sh: '#000000', so: 0, lt: 0, sky: '#04050b', g1: '#04050b', g2: '#04050b'}};
function skin(look, pal) {
  const fam = T[look] ? look : 'stardust', k = T[fam][pal] || T[fam].default, [kind, g] = LOOK[fam], pale = lum(k[0]) > .5, wht = pale && lum(k[1]) > .6;
  let ink = k[1];
  for (let i = 0; i < 12 && !wht && con(mx(k[0], '#000000', .3), ink) < 3.8; i++) ink = mx(ink, pale || lum(k[0]) > .25 && lum(ink) < lum(k[0]) ? '#000000' : '#ffffff', .12);
  return {kind, dk: wht ? .555 : .8, base: k[0], ink, edge: k[2], glow: g, ok: GREEN[kind], no: REDS[kind], crit: GOLD, luck: LUCK[kind], gold: LUCK[kind][4], lglow: LGLOW[kind], ground: GROUND[fam]};
}
module.exports = {T, skin, rgb};
