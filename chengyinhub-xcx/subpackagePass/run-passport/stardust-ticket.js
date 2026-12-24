// 合上以后升上来的那张票和它背后的底：样子、位置、大小照票夹现在那一页（subpackageMember/signup 的 glass-deck.js、index.wxss）。
// 跨分包拿不到那份代码，这里只把停稳的那一格画成两张图；那一页变了，这里要跟着变。不碰 wx
const { clamp, mix, smooth } = require('./kit.js');
const { round, ramp } = require('./stardust-paint.js');
const TONE = require('./skins/passport-stardust.js').ticket;

// 铺满、裁中间：图上取哪一块
const crop = (im, w, h) => { const k = Math.max(w / im.width, h / im.height), a = w / k, b = h / k; return [(im.width - a) / 2, (im.height - b) / 2, a, b]; };

// 横竖各糊一遍。s 是糊多宽（像素），边上照最外那一格算；clear 为真时边外是透明的
function blur(x, w, h, s, clear) {
  const im = x.getImageData(0, 0, w, h), n = Math.ceil(s * 3), K = Array.from({ length: n * 2 + 1 }, (_, i) => Math.exp(-((i - n) ** 2) / (2 * s * s))), sum = K.reduce((a, b) => a + b), at = (v, m) => Math.min(m - 1, Math.max(0, v));
  let a = Float32Array.from(im.data), b = new Float32Array(a.length);
  for (const [dx, dy] of [[1, 0], [0, 1]]) {
    for (let y = 0, o = 0; y < h; y += 1) for (let q = 0; q < w; q += 1, o += 4) {
      let r = 0, g = 0, l = 0, z = 0;
      for (let i = -n; i <= n; i += 1) { const u = q + i * dx, v = y + i * dy; if (clear && (u < 0 || v < 0 || u >= w || v >= h)) continue; const p = (at(v, h) * w + at(u, w)) * 4, k = K[i + n]; r += a[p] * k; g += a[p + 1] * k; l += a[p + 2] * k; z += a[p + 3] * k; }
      b[o] = r / sum; b[o + 1] = g / sum; b[o + 2] = l / sum; b[o + 3] = z / sum;
    }
    [a, b] = [b, a];
  }
  im.data.set(a); x.putImageData(im, 0, 0);
}
// 封面下半截的平均色，压暗到白字读得清
function shadeOf(x, w, h) {
  const half = Math.floor(h / 2), d = x.getImageData(0, half, w, h - half).data, c = [0, 0, 0];
  for (let i = 0; i < d.length; i += 4) for (let j = 0; j < 3; j += 1) c[j] += d[i + j];
  c.forEach((v, j) => { c[j] = v / (d.length / 4) / 255; }); const l = .299 * c[0] + .587 * c[1] + .114 * c[2], s = Math.min(1, .32 / Math.max(l, .001));
  return c.map((v) => clamp(l * s + (v - l) * s * 1.25));
}
// 票下半截压的那层是什么颜色：[r, g, b] 0～255。票夹画布没好以前垫着的那张也用它，不先暗一下
function tone(make, im, { w, h }) { const A = 36, B = Math.round(A * h / w), c = make(A, B), x = c.getContext('2d'); x.drawImage(im, ...crop(im, w, h), 0, 0, A, B); const q = shadeOf(x, A, B).map((v) => Math.round(v * 255)); c.width = c.height = 1; return q; }
const css = (c, a) => `rgba(${c.map((v) => Math.round(clamp(v) * 255)).join(',')},${a})`;
const steps = (f, n = 12) => Array.from({ length: n + 1 }, (_, i) => [i / n, f(i / n)]);

// 票名：先试一行放不放得下，再试两行；两行先在「 · 」处断，末行不留一两个字
function title(x, t, max, sizes, font) {
  const wide = (s) => x.measureText(s).width, cs = [...t], join = (a) => a.join(''), dot = t.indexOf(' · ');
  for (const s of sizes) { x.font = font(s); if (wide(t) <= max) return { s, L: [t] }; }
  for (const s of sizes) {
    x.font = font(s); if (dot > 0) { const L = [t.slice(0, dot), t.slice(dot + 3)]; if (L.every((q) => wide(q) <= max)) return { s, L }; }
    let i = cs.length; while (i > 1 && wide(join(cs.slice(0, i))) > max) i -= 1;
    if (wide(join(cs.slice(i))) <= max) { if (cs.length - i < 3) i = Math.ceil(cs.length / 2); return { s, L: [join(cs.slice(0, i)), join(cs.slice(i))] }; }
  }
  const s = sizes[sizes.length - 1]; let i = cs.length; while (i > 1 && wide(join(cs.slice(0, i))) > max) i -= 1; let e = cs.slice(i); while (e.length > 1 && wide(`${join(e)}…`) > max) e = e.slice(0, -1); return { s, L: [join(cs.slice(0, i)), `${join(e)}…`] };
}
// t：{image 封面, title 票名, sub 说明, tag 角上的字}。没有封面就是那一页自己的灰底，不拿照片顶
function face(make, t, { w, h, r }, D) {
  const c = make(Math.round(w * D), Math.round(h * D)), x = c.getContext('2d'), k = w / 330, im = t.image; x.scale(c.width / w, c.height / h); round(x, 0, 0, w, h, r); x.clip();
  let low = TONE.none;
  if (im) {
    const A = 36, B = Math.round(A * h / w), m = make(A, B), y = m.getContext('2d'), q = crop(im, w, h); y.drawImage(im, ...q, 0, 0, A, B); low = shadeOf(y, A, B);
    x.imageSmoothingQuality = 'high'; x.drawImage(im, ...q, 0, 0, w, h);
    blur(y, A, B, 2.4); const f = make(A * 4, B * 4), z = f.getContext('2d'); z.imageSmoothingQuality = 'high'; z.drawImage(m, 0, 0, f.width, f.height); // 下半截渐渐糊开
    z.globalCompositeOperation = 'destination-in'; z.fillStyle = ramp(z.createLinearGradient(0, 0, 0, f.height), steps((v) => css([0, 0, 0], smooth(.38, .86, v)), 24)); z.fillRect(0, 0, f.width, f.height); x.drawImage(f, 0, 0, w, h); m.width = m.height = f.width = f.height = 1;
  } else { x.fillStyle = ramp(x.createLinearGradient(0, 0, 0, h), [[0, css(low.map((v) => v * 1.5), 1)], [1, css(low.map((v) => v * .7), 1)]]); x.fillRect(0, 0, w, h); }
  x.fillStyle = ramp(x.createLinearGradient(0, 0, 0, h), [[0, css(low, 0)], [.4, css(low, 0)], [.64, css(low, .5)], [1, css(low, .92)]]); x.fillRect(0, 0, w, h);
  const font = (s, wt) => `${wt} ${s}px sans-serif`; let y = h - 26 * k; x.textAlign = 'center'; x.textBaseline = 'alphabetic';
  const cut = (t.sub || '').indexOf(' · '), said = cut < 0 ? [t.sub, ''] : [t.sub.slice(0, cut), t.sub.slice(cut + 3)];
  x.font = font(Math.round(15 * k), 'normal'); for (const [s, a] of [[said[1], .72], [said[0], .88]]) if (s) { x.fillStyle = TONE.white(a); x.fillText(s, w / 2, y, w - 32 * k); y -= 20 * k; }
  y -= 10 * k; const q = title(x, t.title || '', w - 40 * k, [34, 30, 26, 23].map((s) => Math.round(s * k)), (s) => font(s, 'bold'));
  x.font = font(q.s, 'bold'); x.fillStyle = TONE.white(1); x.shadowColor = TONE.shadow; x.shadowBlur = 8 * k; for (const s of q.L.slice().reverse()) { x.fillText(s, w / 2, y); y -= q.s * 1.12; } x.shadowBlur = 0; x.shadowColor = TONE.clear;
  if (t.tag) { x.font = font(Math.round(14 * k), 'bold'); const b = x.measureText(t.tag).width + 24 * k; x.fillStyle = TONE.white(.24); round(x, 16 * k, 16 * k, b, 30 * k, 15 * k); x.fill(); x.fillStyle = TONE.white(1); x.textAlign = 'left'; x.textBaseline = 'middle'; x.fillText(t.tag, 28 * k, 31 * k + .5); }
  return c;
}
// 票夹的底：封面放大、糊得很开，再压一层从上到下越来越深的黑。小小一张，放大着用
function wall(make, im, sw, sh) {
  const A = 24, B = Math.round(A * sh / sw), c = make(A, B), x = c.getContext('2d'); x.fillStyle = css(TONE.wall, 1); x.fillRect(0, 0, A, B); if (!im) return c;
  const e = 77 / 750 * A, W = (A + e * 2) * 1.15, H = (B + e * 2) * 1.15, n = Math.ceil(W), m = Math.ceil(H), q = make(n, m), y = q.getContext('2d'); y.drawImage(im, ...crop(im, W, H), 0, 0, n, m);
  const lift = y.getImageData(0, 0, n, m), d = lift.data; for (let i = 0; i < d.length; i += 4) { const l = d[i] * .213 + d[i + 1] * .715 + d[i + 2] * .072; for (let j = 0; j < 3; j += 1) d[i + j] = l + (d[i + j] - l) * 1.2; } y.putImageData(lift, 0, 0);
  const p = make(n * 2, m * 2), z = p.getContext('2d'); z.drawImage(q, n / 2, m / 2); blur(z, n * 2, m * 2, 120 / 750 * A * 1.15); // 边外是透明的，糊完边上会暗下去，和那一页一样
  const D = z.getImageData(0, 0, n * 2, m * 2).data, o = x.getImageData(0, 0, A, B);
  for (let v = 0; v < B; v += 1) { const f = (v + .5) / B, k = 1 - (f < .62 ? .3 : mix(.3, .55, (f - .62) / .38)); for (let u = 0; u < A; u += 1) { const a = (Math.floor(m + (v - B / 2)) * n * 2 + Math.floor(n + (u - A / 2))) * 4, g = (v * A + u) * 4, on = D[a + 3] / 255; for (let j = 0; j < 3; j += 1) o.data[g + j] = (D[a + j] + TONE.wall[j] * 255 * (1 - on)) * k; } }
  x.putImageData(o, 0, 0); [q, p].forEach((s) => { s.width = s.height = 1; }); return c;
}

module.exports = { face, wall, tone };
