'use strict';
// 替身：q-kit 的 mat.js 到了就用它的 blur，删掉这个。
/** 方框模糊，来回两遍 */
function blur(a, w, h, r, times) {
  const b = new Float32Array(a.length);
  const k = 2 * r + 1;
  for (let t = 0; t < times; t += 1) {
    for (let y = 0; y < h; y += 1) {
      let s = 0;
      for (let x = -r; x <= r; x += 1) s += a[y * w + Math.min(w - 1, Math.max(0, x))];
      for (let x = 0; x < w; x += 1) { b[y * w + x] = s / k; s += a[y * w + Math.min(w - 1, x + r + 1)] - a[y * w + Math.max(0, x - r)]; }
    }
    for (let x = 0; x < w; x += 1) {
      let s = 0;
      for (let y = -r; y <= r; y += 1) s += b[Math.min(h - 1, Math.max(0, y)) * w + x];
      for (let y = 0; y < h; y += 1) { a[y * w + x] = s / k; s += b[Math.min(h - 1, y + r + 1) * w + x] - b[Math.max(0, y - r) * w + x]; }
    }
  }
  return a;
}

module.exports = { blur };
