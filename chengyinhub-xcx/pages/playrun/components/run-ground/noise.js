/* 和原型着色器里同一组噪声，结果一样，所以灯牌的倒影、水洼、颗粒都落在同一个地方。 */
const fr = v => v - Math.floor(v);
function H(x, y) { let a = fr(x * 123.34), b = fr(y * 456.21); const q = a * (a + 45.32) + b * (b + 45.32); a += q; b += q; return fr(a * b); }
/* px、py 给了就按这么多格循环，能无缝拼 */
function N(x, y, px, py) {
  const ix = Math.floor(x), iy = Math.floor(y); let f = x - ix, g = y - iy; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g);
  let x0 = ix, x1 = ix + 1, y0 = iy, y1 = iy + 1;
  if (px) { x0 = (x0 % px + px) % px; x1 = (x1 % px + px) % px; } if (py) { y0 = (y0 % py + py) % py; y1 = (y1 % py + py) % py; }
  const a = H(x0, y0), b = H(x1, y0), c = H(x0, y1), d = H(x1, y1), u = a + (b - a) * f, w = c + (d - c) * f; return u + (w - u) * g;
}
const step = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function rng(seed) { let s = seed >>> 0 || 1; return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
module.exports = { H, N, step, rng };
