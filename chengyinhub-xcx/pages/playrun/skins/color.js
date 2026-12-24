// 颜色换算，纯函数。算法和网页 skin.js 的 rgb lum con mx 一样。
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

function lum(hex) {
  const [r, g, b] = rgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.04 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a, b) {
  const x = lum(a);
  const y = lum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

function mix(a, b, t) {
  const to = rgb(b);
  const hex = rgb(a).map((v, i) => Math.round(v + (to[i] - v) * t).toString(16).padStart(2, '0'));
  return `#${hex.join('')}`;
}

const WHITE = '#ffffff', BLACK = '#000000', INK = '#1b1c21';
/** 写在 bg 上的字：想用的颜色看不清，就换黑或白 */
const inkOn = (bg, ink) => (contrast(bg, ink) >= 3 ? ink : lum(bg) > 0.25 ? INK : WHITE);

module.exports = { rgb, lum, contrast, mix, inkOn, WHITE, BLACK, INK };
