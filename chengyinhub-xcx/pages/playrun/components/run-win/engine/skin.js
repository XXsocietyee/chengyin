/* 输赢那一下的颜色。主题和配色从底座认；这里只有底座没有的：光的颜色，和故事那张底压成地面以后有多亮（在网页上量的）。 */
'use strict';
const { lookOf, palOf, PALS } = require('../../../core/look.js'), { mix, rgb, skin: base } = require('../../../skins/index.js');
/* 地面亮处，按 PALS 的顺序：默认、红、黄、蓝、白 */
const G1 = { stardust: ['#606061', '#786367', '#78725f', '#626a67', '#f3f4f5'], paper: ['#6a665d', '#f4f0e8', '#ece3d1', '#e5d7c3', '#f2f0ec'], survival: ['#555963', '#788190', '#8b9bb2', '#7e8b98', '#d5d7d5'], cyber: ['#555555', '#67606b', '#655954', '#5c5f65', '#5f6268'] }; /* ds-ok 画布里的光，照原型 */
/* 开演以后天空盖住后面那一页，用的就是这个颜色（网页 --sky，在网页上量的）。顺序同上 */
const SKY = { stardust: ['#101011', '#2f1419', '#2f270f', '#141f1b', '#edeef1'], paper: ['#252421', '#ede5d5', '#dccaa5', '#cfb289', '#eae6de'], survival: ['#293247', '#7d8d9f', '#46699c', '#a8b2bf', '#b3b2aa'], cyber: ['#07070b', '#171527', '#140d0d', '#0f1319', '#0c1018'] }; /* ds-ok 画布里的光，照原型 */
/* 地面那层自己有多实：它盖着的地方，天光照不进来 */
const FLOOR = { stardust: .06, paper: 1, survival: .06, cyber: .16 };
/* a 光的亮处，f 光的本色；r 赢了漫开的那一圈；k 是主题编号，也决定光碰到的是什么（尘、纸、雪、石板） */
const LIGHT = { stardust: { k: 0, a: '#f1fff6', f: '#6df0a8', r: '#a9f5cb' }, paper: { k: 1, a: '#fff2c4', f: '#59b873', r: '#ffd27a' }, survival: { k: 2, a: '#ffe9b4', f: '#ffc766', r: '#ff9a4a' }, cyber: { k: 3, a: '#d9ffe6', f: '#27e08a', r: '#27e08a' } }; /* ds-ok 画布里的光，照原型 */
/* 它的光；金的亮处和本色；差的那一截；没走到的那根细线（深底、浅底） */
const SAME = { hers: '#ffdf9a', gold: ['#ffe3a0', '#ffb21c'], miss: '#ff4a32', empty: ['#ffffff', '#1d2430'] }; /* ds-ok 画布里的光，照原型 */
const lightOf = (look, pal) => Object.assign({ g1: G1[lookOf(look)][PALS.indexOf(palOf(pal))], sky: SKY[lookOf(look)][PALS.indexOf(palOf(pal))], floor: FLOOR[lookOf(look)] }, LIGHT[lookOf(look)], SAME);
/* 地面没受光的地方 [r,g,b]：原型的 g1 是它往白（浅底）或往字色（深底）掺出来的，这里倒着算回去；lit 是脚下那一摊光 */
function groundOf(look, pal) {
  const c = base(look, pal), g = rgb(lightOf(look, pal).g1), pale = !!c.light, to = pale ? [255, 255, 255] : rgb(c.ink), k = pale ? 0.5 : 0.34, l = c.look;
  const lit = pale ? '#fffcf4' : l === 'paper' ? '#ffce8a' : l === 'survival' ? mix(c.ink, '#bed2eb', 0.5) : l === 'cyber' ? mix(c.ink, c.acc2, 0.3) : mix(c.ink, c.acc, 0.5); /* ds-ok 原型 stage.js 的 lit */
  return { low: g.map((v, i) => Math.max(0, Math.min(255, (v - to[i] * k) / (1 - k)))), lit: rgb(lit), pool: pale || l === 'survival' || l === 'cyber' ? 0.22 : 0.27, dusk: l !== 'paper' ? 0 : pale ? 0.035 : 0.1 };
}
module.exports = { lightOf, groundOf };
