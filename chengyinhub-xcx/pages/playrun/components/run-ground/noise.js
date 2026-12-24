/* 和原型着色器里同一组噪声，结果一样，所以灯牌的倒影、水洼、颗粒都落在同一个地方。 */
/* 显卡用单精度算，这里也得按单精度，不然落点全变 */
const F = Math.fround, KX = F(123.34), KY = F(456.21), KD = F(45.32);
function H(x, y) { let a = F(F(x) * KX), b = F(F(y) * KY); a = F(a - Math.floor(a)); b = F(b - Math.floor(b)); const q = F(F(a * F(a + KD)) + F(b * F(b + KD))); a = F(a + q); b = F(b + q); const c = F(a * b); return F(c - Math.floor(c)); }
/* px、py 给了就按这么多格循环，能无缝拼 */
function N(x, y, px, py) {
  const ix = Math.floor(x), iy = Math.floor(y); let f = x - ix, g = y - iy; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g);
  let x0 = ix, x1 = ix + 1, y0 = iy, y1 = iy + 1;
  if (px) { x0 = (x0 % px + px) % px; x1 = (x1 % px + px) % px; } if (py) { y0 = (y0 % py + py) % py; y1 = (y1 % py + py) % py; }
  const a = H(x0, y0), b = H(x1, y0), c = H(x0, y1), d = H(x1, y1), u = a + (b - a) * f, w = c + (d - c) * f; return u + (w - u) * g;
}
/* 只有一个方向在变：y 是整数时和 N 一样，省一半 */
function N1(x, y) { const i = Math.floor(x); let f = x - i; f = f * f * (3 - 2 * f); const a = H(i, y); return a + (H(i + 1, y) - a) * f; }
const step = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function rng(seed) { let s = seed >>> 0 || 1; return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
module.exports = { H, N, N1, step, rng };
