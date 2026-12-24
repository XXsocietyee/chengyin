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

// 两张 512×512 的噪声：fb 云状，wn 白噪。种子固定，每次一样。第一次用才算，之后共用。
// 手机上整张算要几百毫秒，切成一百来小段：warm() 趁玩家还在读故事一段一段算好，没算完就要用的话 noise() 当场补完
const N = 512;
let FB = null;
let WN = null;
let todo = null;

function plan() {
  let s = 7;
  const r = () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  FB = new Float32Array(N * N);
  WN = new Float32Array(N * N);
  todo = [];
  const cut = (total, size, fn) => {
    for (let a = 0; a < total; a += size) todo.push(() => fn(a, Math.min(total, a + size)));
  };
  let amp = 0.5;
  let sum = 0;
  cut(N * N, N * 16, (a, b) => {
    for (let i = a; i < b; i += 1) WN[i] = r();
  });
  for (let c = 8; c <= 256; c *= 2) {
    const g = new Float32Array(c * c);
    const q = N / c;
    // 横着那一遍每一列都一样、每 q 行才换：先算好，一个点只剩竖着混一次。数和一个点一个点算的一模一样
    const at = new Uint16Array(N);
    const to = new Uint16Array(N);
    const fx = new Float64Array(N);
    let low = null;
    const line = (y0) => {
      const L = new Float64Array(N);
      for (let x = 0; x < N; x += 1) L[x] = mix(g[y0 * c + at[x]], g[y0 * c + to[x]], fx[x]);
      return L;
    };
    cut(c * c, N * 16, (a, b) => {
      for (let i = a; i < b; i += 1) g[i] = r();
    });
    todo.push(() => {
      for (let x = 0; x < N; x += 1) {
        const gx = x / q;
        at[x] = gx | 0;
        to[x] = (at[x] + 1) % c;
        const f = gx - at[x];
        fx[x] = f * f * (3 - 2 * f);
      }
      low = line(0);
    });
    cut(c, Math.max(1, 32 / q), (a, b) => {
      for (let y0 = a; y0 < b; y0 += 1) {
        const top = low;
        low = line((y0 + 1) % c);
        for (let k = 0; k < q; k += 1) {
          const f = k / q;
          const fy = f * f * (3 - 2 * f);
          const row = (y0 * q + k) * N;
          for (let x = 0; x < N; x += 1) FB[row + x] += amp * mix(top[x], low[x], fy);
        }
      }
    });
    todo.push(() => {
      sum += amp;
      amp *= 0.56;
    });
  }
  cut(N * N, N * 64, (a, b) => {
    for (let i = a; i < b; i += 1) FB[i] = clamp((FB[i] / sum - 0.5) * 2.1 + 0.5);
  });
}

function noise() {
  if (!todo) plan();
  while (todo.length) todo.shift()();
  return { fb: FB, wn: WN, n: N };
}

// later(fn)：等一小会儿再做，页面给
function warm(later) {
  if (!todo) plan();
  if (!todo.length) return;
  todo.shift()();
  later(() => warm(later));
}

// 取一点的噪声，坐标随便给，会绕回来
function fb(x, y) {
  if (!todo || todo.length) noise();
  return FB[((y | 0) & 511) * N + ((x | 0) & 511)];
}
function wn(x, y) {
  if (!todo || todo.length) noise();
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

module.exports = { clamp, mix, smooth, lum, hex, mixHex, spring, noise, warm, fb, wn, ease };
