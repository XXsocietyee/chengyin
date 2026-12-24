/* 小图：心、星、爪印、箭头、二十面骰。都是几笔线，颜色跟着配色走。路径照原型 STAT_IC、D20、cueTex('up')。 */
'use strict';
const { css } = require('../../run-points/engine/solid.js');
const uri = s => 'data:image/svg+xml,' + encodeURIComponent(s);
const svg = (box, body) => uri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${box} ${box}">${body}</svg>`);
const d20 = (a, b, e) => svg(40, `<path fill="${a}" d="M20 1.5 36.5 11v18L20 38.5 3.5 29V11Z"/><path fill="${b}" d="M20 9 30.5 27h-21Z"/><path fill="none" stroke="${e}" opacity=".8" stroke-width="1.1" stroke-linejoin="round" d="M20 1.5V9M36.5 11 20 9 3.5 11M36.5 11l-6 16M3.5 11l6 16M36.5 29l-6-2M3.5 29l6-2M20 38.5 30.5 27h-21Z"/>`);
const up = c => { const p = 'M32 54V12M17 27 32 12l15 15', l = (k, w) => `<path d="${p}" fill="none" stroke="${k}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`; return svg(64, l('#0000003d', 8.5) + l(c, 4.5)); }; /* ds-ok 一圈很淡的暗影，白边不要 */
/* 「摇一摇手机 / 往上划」那行字和箭头：四套各自的颜色，照网页 guide.css。别的跟正文的字 */
const HOW = { paper: ['#f6dfae', '#2c1a0c'], survival: ['#ffd2a0'], cyber: ['#b4f4ff'] }, how = (look, ink, light) => (HOW[look] || [])[light ? 1 : 0] || ink; /* ds-ok */
function art(look, s, light) {
  const c = how(look, s.ink, light);
  return {
    n: d20(s.d1, s.d2, s.de), ok: d20(s.dy1, s.dy2, s.dye), no: d20(s.dx1, s.dx2, s.dxe), luck: d20('#7a5410', '#ffd766', '#ffe9a8'), off: d20('#3a3c42', '#4a4d55', '#6b6f78'), /* ds-ok */
    sta: css('sta', look, light).slice(22, -2), heart: css('hp', look, light).slice(22, -2),   // 和分点那屏同一颗；外面那层 background-image:url("") 去掉
    arcs: svg(48, `<path d="M7 16.900c-2.400 4.400-2.400 9.800 0 14.200M41 16.900c2.400 4.400 2.400 9.800 0 14.200" fill="none" stroke="${c}" stroke-width="2.800" stroke-linecap="round"/>`),
    star: svg(24, '<path fill="#34c759" d="M12 3l2.4 5.6 6.1.6-4.6 4 1.4 6-5.3-3.2L6.7 19.2l1.4-6-4.6-4 6.1-.6z"/>'), /* ds-ok */
    paw: svg(24, '<g fill="#f2a65a"><ellipse cx="5.4" cy="11" rx="2.1" ry="2.8"/><ellipse cx="9.6" cy="6.6" rx="2.1" ry="2.9"/><ellipse cx="14.4" cy="6.6" rx="2.1" ry="2.9"/><ellipse cx="18.6" cy="11" rx="2.1" ry="2.8"/><path d="M12 11.2c2.8 0 5.6 3.6 5.6 6.100 0 1.900-1.500 2.700-3 2.700-1.100 0-1.700-.5-2.600-.5s-1.500.5-2.600.5c-1.500 0-3-.8-3-2.700 0-2.500 2.800-6.100 5.600-6.100z"/></g>'), /* ds-ok */
    arrow: up(c)
  };
}
/* 平面的两颗，和立体的同一副样子：暗石头、亮棱。cut 还没停稳，数字是刻痕；lit 停稳了或者它那颗，数字亮着；ok no luck 变色，off 压灭。
   四套石头：[面, 朝人那面, 棱, 刻痕]，照立体那颗在画面上的颜色取的 */
const STONE = { stardust: ['#1f222b', '#0b0c11', '#c3cad6', '#5b626e'], paper: ['#3b3429', '#221c14', '#8a7140', '#7d6638'], survival: ['#3d4148', '#1c1a1a', '#a7b0ba', '#7f5a2a'], cyber: ['#20242e', '#0c0f15', '#559fae', '#46525f'] }; /* ds-ok 骰子的颜色，照立体的那颗 */
function flatArt(look, die) {
  const [a, b, e, n] = STONE[look] || STONE.stardust, one = (rim, ink) => [d20(a, b, rim), ink];
  return { cut: one(e, n), warm: one(e, '#ff9c4a'), lit: one(die.glow, die.glow), ok: one(die.ok, die.ok), no: one(die.no, die.no), luck: one(die.lglow, die.lglow), off: [d20('#1b1c20', '#141519', '#4a4d55'), '#6b6f78'] }; /* ds-ok 同上 */
}
module.exports = { art, flatArt, how };
