// 小程序画布不一定有模糊滤镜和锥形渐变：先逐点算好，存成一张小图，用的时候贴。不碰 wx。
const erf = (x) => { const a = Math.abs(x), d = 1 + a * (0.278393 + a * (0.230389 + a * (0.000972 + a * 0.078108))); return Math.sign(x) * (1 - 1 / d ** 4); };

// 边是糊的长方块，等于 filter: blur(s) 再填 w×h。单位都是像素；贴的时候左上角往外让 pad
function softBox(make, w, h, s, [r, g, b, a]) {
  const pad = Math.ceil(s * 3);
  const c = make(Math.ceil(w) + pad * 2, Math.ceil(h) + pad * 2);
  const x = c.getContext('2d');
  const im = x.createImageData(c.width, c.height);
  const line = (n, len) => Array.from({ length: n }, (_, i) => (erf((i + 0.5 - pad) / (s * Math.SQRT2)) - erf((i + 0.5 - pad - len) / (s * Math.SQRT2))) / 2);
  const X = line(c.width, w), Y = line(c.height, h);
  for (let j = 0, i = 0; j < c.height; j++) for (let k = 0; k < c.width; k++, i += 4) { im.data[i] = r; im.data[i + 1] = g; im.data[i + 2] = b; im.data[i + 3] = a * 255 * X[k] * Y[j]; }
  x.putImageData(im, 0, 0);
  return { c, pad };
}

// 一圈颜色转过去的圆片，等于 createConicGradient。from 是起头的角度，stops 是等距的 [r, g, b]
function cone(make, radius, from, stops) {
  const n = Math.ceil(radius * 2) + 2, m = n / 2, T = Math.PI * 2;
  const c = make(n, n);
  const x = c.getContext('2d');
  const im = x.createImageData(n, n);
  for (let j = 0, i = 0; j < n; j++) for (let k = 0; k < n; k++, i += 4) {
    const dx = k + 0.5 - m, dy = j + 0.5 - m;
    const u = (((Math.atan2(dy, dx) - from) / T) % 1 + 1) % 1 * (stops.length - 1);
    const p = stops[Math.floor(u)], q = stops[Math.min(Math.floor(u) + 1, stops.length - 1)], f = u % 1;
    for (let v = 0; v < 3; v++) im.data[i + v] = p[v] + (q[v] - p[v]) * f;
    im.data[i + 3] = 255 * Math.max(0, Math.min(1, radius - Math.hypot(dx, dy) + 0.5));
  }
  x.putImageData(im, 0, 0);
  return c;
}

module.exports = { softBox, cone };
