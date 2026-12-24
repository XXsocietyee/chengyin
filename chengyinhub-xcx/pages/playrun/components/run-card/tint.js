/* 颜色算术：只认 #rrggbb。对比度按 WCAG 算。 */
const { rgb, lum, contrast } = require('../../skins/color.js');
const hex = (v) => '#' + v.map((n) => Math.round(Math.max(0, Math.min(255, n))).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => { const q = rgb(b); return hex(rgb(a).map((v, i) => v + (q[i] - v) * t)); };
const alpha = (c, a) => 'rgba(' + rgb(c).join(',') + ',' + a + ')';
/* 把 ink 往更看得清的那一头（或指定的 toward）推，直到对每一个底都够 min */
function readable(ink, grounds, min, toward) {
  const worst = (c) => Math.min.apply(null, grounds.map((g) => contrast(c, g)));
  if (worst(ink) >= min) return ink;
  const to = toward || (worst('#ffffff') >= worst('#000000') ? '#ffffff' : '#000000');
  for (let t = 0.05; t < 1; t += 0.05) { const c = mix(ink, to, t); if (worst(c) >= min) return c; }
  return to;
}

module.exports = { rgb, mix, alpha, lum, contrast, readable };
