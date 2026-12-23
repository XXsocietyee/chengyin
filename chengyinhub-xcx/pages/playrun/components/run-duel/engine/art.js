/* 小图：心、星、爪印、箭头、二十面骰。都是几笔线，颜色跟着配色走。路径照原型 STAT_IC、D20、cueTex('up')。 */
'use strict';
const uri = s => 'data:image/svg+xml,' + encodeURIComponent(s);
const svg = (box, body) => uri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${box} ${box}">${body}</svg>`);
const d20 = (a, b, e) => svg(40, `<path fill="${a}" d="M20 1.5 36.5 11v18L20 38.5 3.5 29V11Z"/><path fill="${b}" d="M20 9 30.5 27h-21Z"/><path fill="none" stroke="${e}" opacity=".8" stroke-width="1.1" stroke-linejoin="round" d="M20 1.5V9M36.5 11 20 9 3.5 11M36.5 11l-6 16M3.5 11l6 16M36.5 29l-6-2M3.5 29l6-2M20 38.5 30.5 27h-21Z"/>`);
const up = c => { const p = 'M32 54V12M17 27 32 12l15 15', l = (k, w) => `<path d="${p}" fill="none" stroke="${k}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`; return svg(64, l('#fffffff2', 8.5) + l(c, 4.5)); };
function art(look, s) {
  return {
    n: d20(s.d1, s.d2, s.de), ok: d20(s.dy1, s.dy2, s.dye), no: d20(s.dx1, s.dx2, s.dxe), luck: d20('#7a5410', '#ffd766', '#ffe9a8'), off: d20('#3a3c42', '#4a4d55', '#6b6f78'),
    heart: svg(24, '<path fill="#ff453a" d="M12 20.5s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.7c0 5.6-7.5 10.2-7.5 10.2z"/>'),
    star: svg(24, '<path fill="#34c759" d="M12 3l2.4 5.6 6.1.6-4.6 4 1.4 6-5.3-3.2L6.7 19.2l1.4-6-4.6-4 6.1-.6z"/>'),
    paw: svg(24, '<g fill="#f2a65a"><ellipse cx="5.4" cy="11" rx="2.1" ry="2.8"/><ellipse cx="9.6" cy="6.6" rx="2.1" ry="2.9"/><ellipse cx="14.4" cy="6.6" rx="2.1" ry="2.9"/><ellipse cx="18.6" cy="11" rx="2.1" ry="2.8"/><path d="M12 11.2c2.8 0 5.6 3.6 5.6 6.100 0 1.900-1.500 2.700-3 2.700-1.100 0-1.700-.5-2.600-.5s-1.500.5-2.600.5c-1.500 0-3-.8-3-2.700 0-2.500 2.800-6.100 5.600-6.100z"/></g>'),
    arrow: up(look === 'paper' ? '#ae3826' : '#e8590c')
  };
}
const lum = c => [1, 3, 5].reduce((n, i, k) => { const v = parseInt(c.slice(i, i + 2), 16) / 255; return n + [0.2126, 0.7152, 0.0722][k] * (v <= 0.04 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)); }, 0);
const con = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
/* 平面的骰子没有刻痕，数字和底子太近就换成深的或白的 */
const readable = (bg, c) => (con(bg, c) >= 3 ? c : lum(bg) > 0.3 ? '#2b3040' : '#ffffff');
module.exports = { art, readable, con };
