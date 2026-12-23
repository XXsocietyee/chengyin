/* 颜色算术：只认 #rrggbb。对比度按 WCAG 算。 */
const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const hex = (v) => '#' + v.map((n) => Math.round(Math.max(0, Math.min(255, n))).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => { const q = rgb(b); return hex(rgb(a).map((v, i) => v + (q[i] - v) * t)); };
const alpha = (c, a) => 'rgba(' + rgb(c).join(',') + ',' + a + ')';
function lum(c) {
  const q = rgb(c).map((v) => { const n = v / 255; return n <= 0.04 ? n / 12.92 : Math.pow((n + 0.055) / 1.055, 2.4); });
  return 0.2126 * q[0] + 0.7152 * q[1] + 0.0722 * q[2];
}
function contrast(a, b) {
  const x = lum(a);
  const y = lum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
/* 把 ink 往更看得清的那一头（或指定的 toward）推，直到对每一个底都够 min */
function readable(ink, grounds, min, toward) {
  const worst = (c) => Math.min.apply(null, grounds.map((g) => contrast(c, g)));
  if (worst(ink) >= min) return ink;
  const to = toward || (worst('#ffffff') >= worst('#000000') ? '#ffffff' : '#000000');
  for (let t = 0.05; t < 1; t += 0.05) { const c = mix(ink, to, t); if (worst(c) >= min) return c; }
  return to;
}

module.exports = { rgb, mix, alpha, lum, contrast, readable };
