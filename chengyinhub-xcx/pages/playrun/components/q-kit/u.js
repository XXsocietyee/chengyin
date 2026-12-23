// 数和颜色的小工具，照搬原型 kit/core.js 的 U 和 kit/entry.js、kit/play.js 的缓动。node、浏览器、微信都能用。
const clamp = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const mix = (a, b, t) => a + (b - a) * t;

function smooth(a, b, x) {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}

// '#rrggbb' → [r, g, b]，0～255
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.substr(i, 2), 16));

// 亮不亮，0～1。和 skins/index.js 的 lum 不是一个算法：那个算对比度，这个是原型判断深浅底用的
function lum(h) {
  const a = hex(h);
  return (a[0] * 0.3 + a[1] * 0.59 + a[2] * 0.11) / 255;
}

function mixHex(a, b, t) {
  const from = hex(a);
  const to = hex(b);
  return `#${from.map((v, i) => `0${Math.round(mix(v, to[i], t)).toString(16)}`.slice(-2)).join('')}`;
}

// 弹簧：s = {x, v}，往 to 走。k 硬度，c 阻尼，dt 秒
function spring(s, to, k, c, dt) {
  let n = Math.ceil(dt / 0.009);
  const h = dt / n;
  while (n > 0) {
    s.v += ((to - s.x) * k - s.v * c) * h;
    s.x += s.v * h;
    n -= 1;
  }
  return s.x;
}

// 两张 512×512 的噪声：fb 云状，wn 白噪。种子固定，每次一样。第一次用才算，之后共用
const N = 512;
let FB = null;
let WN = null;

function noise() {
  if (FB) return { fb: FB, wn: WN, n: N };
  let s = 7;
  const r = () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  FB = new Float32Array(N * N);
  WN = new Float32Array(N * N);
  let amp = 0.5;
  let sum = 0;
  for (let i = 0; i < N * N; i += 1) WN[i] = r();
  for (let c = 8; c <= 256; c *= 2) {
    const g = new Float32Array(c * c);
    const q = N / c;
    for (let i = 0; i < g.length; i += 1) g[i] = r();
    for (let y = 0; y < N; y += 1) {
      const gy = y / q;
      const y0 = gy | 0;
      let fy = gy - y0;
      fy = fy * fy * (3 - 2 * fy);
      const y1 = (y0 + 1) % c;
      for (let x = 0; x < N; x += 1) {
        const gx = x / q;
        const x0 = gx | 0;
        let fx = gx - x0;
        fx = fx * fx * (3 - 2 * fx);
        const x1 = (x0 + 1) % c;
        FB[y * N + x] += amp * mix(
          mix(g[y0 * c + x0], g[y0 * c + x1], fx),
          mix(g[y1 * c + x0], g[y1 * c + x1], fx),
          fy,
        );
      }
    }
    sum += amp;
    amp *= 0.56;
  }
  for (let i = 0; i < FB.length; i += 1) FB[i] = clamp((FB[i] / sum - 0.5) * 2.1 + 0.5);
  return { fb: FB, wn: WN, n: N };
}

// 取一点的噪声，坐标随便给，会绕回来
function fb(x, y) {
  if (!FB) noise();
  return FB[((y | 0) & 511) * N + ((x | 0) & 511)];
}
function wn(x, y) {
  if (!WN) noise();
  return WN[((y | 0) & 511) * N + ((x | 0) & 511)];
}

const ease = {
  // t 在 a～b 里走了多少，0～1
  seg: (t, a, b) => clamp((t - a) / (b - a)),
  out: (x) => 1 - Math.pow(1 - clamp(x), 3),
  in: (v) => {
    const x = clamp(v);
    return x * x * x;
  },
  io: (v) => {
    const x = clamp(v);
    return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  },
  back: (v) => {
    const x = clamp(v) - 1;
    return 1 + 2.3 * x * x * x + 1.3 * x * x;
  },
};

module.exports = { clamp, mix, smooth, lum, hex, mixHex, spring, noise, fb, wn, ease };
