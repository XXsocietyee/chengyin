/* 纸本骰子上的 0～9：霞鹜文楷的笔画轮廓，一个字一条 [字宽, 轮廓]，一千个单位一个字高。x,y 是点，带 ~ 的不在线上（二次曲线的控制点），| 隔开两圈。
   LXGW WenKai, Copyright 2021-2026 LXGW, SIL Open Font License 1.1（https://openfontlicense.org）。取自原型已裁剪的那一份，只留十个数字，没有改形状。
   别的主题画不出字时也用它：自己填，不用二维画布，所以数字一定有。 */
/* 十条用 / 隔开，整串压过（core/inflate.js），第一次用才解。test/digits.test.js 拿压之前的指纹比 */
const {inflate} = require('../../../core/inflate.js');
const ZIP = 'VVdbci05CNsKCyAV8zZ7u9VrnxI4H/MTKc5JNwYhOHab7yWPZMn+hkTqR3YPpyZZCGecj0wuCGn4HogH+5UlevIjKWMxJ7nNbR+pN3t8ZOHAf9LO6UUawiWGl8QSN+PMpNDLUfYNsfBBaQRWyu3kcvhH7kdy9RF1vkV49T0f0BG/iHJkkujlFISbyhmN//Qhv1rFUqTVLCcG8ySpG8eN/WCUzquiZB+xxPCRWpLHkAPnPEXqhxN31muc7aRdXHi/qTwSl/PmI4jIQjlVHzlnUEQmcT9/IKhBLkHo/v1aXsY7g4sknRHRMf5x6oufV/jHP4pivQOhH2Vx3o+qGcW7hvojW2L3I7VkrUJpjK0vFHHY/0g0omzcsT9SPMonpZejkbISjhCSLA4fbVwOxV9Ul/TlyLM46tHkVEQ+wlJS9ScKPUtCnVNlid/RS7FN6lJZu0jFWRA3xJhO0sHQs0JyTY6yXIqDUwpIuT8KazZb/HmP/xEK8fnVrbm+X5NgQ1wFSSpyZGxupNLAj6SbrWKJH/9IRdhPkLmzQ6V+plnILThEvyWxBxny119Cqu9AkO86JI6c4mraICRae9DBUXcwxVF7pNJIWl9/SYKQn9dwkwCTJd61cfhoq1BwJcetUGZvXHPSVKyQPYhEfORX2CGS9G1CPfm68VxWW5EZRfP8HxpMP7qHxRB3LUKrYkJiwQ1Vi69fuAy61viIZ7KULlGpRdzcrkxNfgPviN6PppB7seRZPEYegtIuoLby11KV7AtSZHXHCwaRahcWjxGpICQ5r1GuLIawZC12zsVV+qObrK4ftbFCPPdwTMqgxG365jo+Cq6N5D7Sh+vo6D/haUOiHiIhgsa7c/1oJYVEYSDIpJ6cZ+m7j8slq0D3LRpSC3sc4s2h55FTkzH8C1D1kGewqpBfoK41Kxo2Qh6pw9LnEVirZLC1kWqxIw0mBkKmuojAYBBeyXb/VNb2VAaH8Gvs0+NoTzSz2BI56LyPSrmcMsbJMljQBTdZpn9O/JFmcZ/kCOaU6mEHIoiY2vjr1T/VOcR2WSqXqNoiZhGCtyt7K7tKhniukjougzqUso3E7bKdnHfbDAqpJS1s6ERg3FWWdZJAIAZUDMtvSdzF6sWel9Qj3Zwwl4ODnCGeOzR9lVS5eAuI9k/OkS0IAnUYpdW0dlquxeZKBZ5hpMc4pX69Dqs6DSY+YLisrx0YMqbRSxCijbmbsyLnINK1aAfFgCLQyj6Ix4rn9w/bxCTVnB0RGcpmOavJHCDWSXe4sGIegwjGv2MiYdjOmlB4TS/BIPLzUdqaUBpryi4Mfs56d8zsuMmJx2sj43hII49GdtCzCNr7kcnwWZJjTYkUX1K49OwKHeya32/YtnNg8vm4MpYHTAm4RB4y0XURLFsx+9KYlfQfgT89nMybrIs7xGFBEoW1Z4ZInl5nyFnSzl2C22H6QUX5hzFQPotBlpNIc5buBO0gx4oCo/Oy1ZJffeKKxb5cZ8bF4Sz5frELWR5StMmZnQ0dlUukdksTf3uUiJHc16KYNDkmiV89ikViiUI+sEKdrcQPm+X3b3YjvYTlyO/0b3FkjJNFQmL+RywxQXejgbEaNB5Gar0HksJx7yMHGhCYRn7//DbHtW0hlH7WinMozN+BOcf1RcxNgwRgNbgO6mtW7AdbwGHLhLn2yhEElmpdT8BY5rCujgnWCna2l2LRs1i2y55uX1lDAZddfYzGUbjGjaAIx86NVdUwePRPzSipCufsWdmcY9ONRTeWRMv362lY1WekBqxkBkjWrE17gGV+5rf4iHG+U/zvu4S/g1mxr44OQp4wPGzQsDZikhgmGCwXB1bO1kIu+dzAlQP6Q8/YbAvoJvv+WSGHNt9lfmYvCuGen0iklUBzyLWz4tl+GlvlqstcdwRb1HxjMTQ8yqH5Ql9ynsXD/PD9IZrdGhD+dsJNsxjIqGHT7bAKn+Ul1wOx8DY5vpJghKHHtiANT7JpMmDIWP8O4wx/xPMhPpErPnSu1CWHPPvNOXKNtwiNvuw/', WIDE = 600;
let LINES = null;
/* 轮廓变成一圈圈折线：两个控制点中间补一个线上的点，每段曲线切成 6 截 */
function lines() {
  if (LINES) return LINES;
  LINES = inflate(ZIP).split('/').map(s => ({w: WIDE, loops: s.split('|').map(c => {
    const p = [], raw = c.split(' ').map(t => { const [x, y] = t.split(','); return [+x, parseFloat(y), !t.endsWith('~')]; });
    raw.forEach((a, i) => { const b = raw[(i + 1) % raw.length]; p.push(a); if (!a[2] && !b[2]) p.push([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, true]); });
    while (!p[0][2]) p.push(p.shift());
    const o = []; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; if (!a[2]) continue; if (b[2]) { o.push([a[0], a[1]]); continue; } const c2 = p[(i + 2) % p.length]; for (let k = 0; k < 6; k++) { const u = k / 6, v = 1 - u; o.push([v * v * a[0] + 2 * u * v * b[0] + u * u * c2[0], v * v * a[1] + 2 * u * v * b[1] + u * u * c2[1]]); } }
    return o;
  })}));
  return LINES;
}
const width = t => [...t.replace(/\D/g, '')].reduce((a, c) => a + lines()[+c].w, 0) / 1000;
/* 把一串数字填进 w×h 的格子，回每个点盖住了多少（0～1）。size 字高，sx 横着压多少，by 基线在第几行；fat 笔画往外描几个点 */
function fill(t, w, h, {size, sx, by, fat}) {
  t = t.replace(/\D/g, ''); const N = 4, W = w * N, H = h * N, hit = new Uint8Array(W * H), k = size / 1000, segs = []; let x0 = w / 2 - width(t) * size * sx / 2;
  for (const c of t) { const g = lines()[+c]; g.loops.forEach(o => o.forEach((a, i) => { const b = o[(i + 1) % o.length]; segs.push([(x0 + a[0] * k * sx) * N, (by - a[1] * k) * N, (x0 + b[0] * k * sx) * N, (by - b[1] * k) * N]); })); x0 += g.w * k * sx; }
  for (let y = 0; y < H; y++) { const Y = y + .5, xs = []; for (const [ax, ay, bx, by2] of segs) if ((ay <= Y) !== (by2 <= Y)) xs.push([ax + (Y - ay) / (by2 - ay) * (bx - ax), ay < by2 ? 1 : -1]); xs.sort((a, b) => a[0] - b[0]); let n = 0; for (let i = 0; i < xs.length - 1; i++) { n += xs[i][1]; if (n) hit.fill(1, y * W + Math.max(0, Math.round(xs[i][0])), y * W + Math.min(W, Math.max(0, Math.round(xs[i + 1][0])))); } }
  const r = fat * N, out = new Float32Array(w * h); let src = hit;
  if (r > 0) { src = new Uint8Array(W * H); const R = Math.ceil(r), span = []; for (let d = -R; d <= R; d++) span.push(d * d > r * r ? -1 : Math.floor(Math.sqrt(r * r - d * d) * sx)); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (!hit[i] || hit[i - 1] && hit[i + 1] && hit[i - W] && hit[i + W]) { if (hit[i]) src[i] = 1; continue; } for (let d = -R; d <= R; d++) { const q = y + d, m = span[d + R]; if (m < 0 || q < 0 || q >= H) continue; src.fill(1, q * W + Math.max(0, x - m), q * W + Math.min(W, x + m + 1)); } } }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (src[y * W + x]) out[(y >> 2) * w + (x >> 2)] += 1 / (N * N);
  return out;
}
module.exports = {fill, width};
