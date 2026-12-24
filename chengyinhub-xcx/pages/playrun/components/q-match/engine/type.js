'use strict';
// 撕口的形状和两边的字，都变成贴图用的数组。搬自原型 kinds/match/kind.js 的 edges、wrap、fit、atlas。
const { mix, smooth, fb } = require('../../q-kit/u.js');
const { blur } = require('../../q-kit/mat.js');
const pen = require('../../q-kit/pen.js');

const D = 2;          // 着色器里的长度按 2 倍算，和屏幕实际几倍没关系
const X0 = 8;         // 左边整张从哪开始

/** 撕口：每一行同一个形状，两头归零，上下能接；上下边也只有一个形状。看形状猜不出谁配谁 */
function edges(mat, H, w) {
  const stone = mat === 'survival';
  const film = mat === 'stardust';
  const n = 1024;
  const o = new Uint8Array(n * 2);
  const nd = stone ? [0, 10, -8, 5, 14, -11, -3, 9, 0] : [0, 9, -7, 3, 12, -10, -2, 8, 0];
  const hn = [2, -5, 4, -3, 6, -4, 1, 5, -6, 3, -2, 4, 0];
  const ease = (z) => (stone ? z : z * z * (3 - 2 * z));
  const knot = (a, k) => { const j = Math.min(a.length - 2, k | 0); return mix(a[j], a[j + 1], ease(k - j)); };
  for (let i = 0; i < n; i += 1) {
    const t = i / (n - 1);
    const y = t * H * D;
    const x = t * w;
    let a = 13 * (smooth(0.27, 0.29, t) - smooth(0.71, 0.73, t));   // 灯牌是一个方榫
    let b = 0;
    if (mat !== 'cyber') {
      const s = film ? 1.2 : 4.5;
      a = (knot(nd, t * 8) * (stone ? 1.35 : 1) + (fb(40, y * s) - 0.5) * { survival: 7, paper: 13, stardust: 5 }[mat]) * Math.min(1, Math.sin(Math.PI * t) * 5);
      b = knot(hn, t * 12) * (film ? 0.5 : 0.8) + (fb(x * s, 77) - 0.5) * { survival: 6, paper: 11, stardust: 4 }[mat];
    }
    o[i * 2] = Math.round((a / 64 + 0.5) * 255);
    o[i * 2 + 1] = Math.round((b / 64 + 0.5) * 255);
  }
  return o;
}

function wrap(g, t, w, f) {
  const L = [];
  let s = '';
  (t.match(/[A-Za-z0-9.%+#&'\-]+|\s+|[\s\S]/g) || []).forEach((k) => {
    if (s && pen.width(g, s + k, f) > w && !/^[，。、：；！？」』）》”’)·,.;:!?%]$/.test(k)) {
      const p = /[「『（《“‘(]$/.exec(s);
      if (p && s.length > 1) { L.push(s.slice(0, -1)); s = p[0] + k; } else { L.push(s); s = k.trim() ? k : ''; }
    } else s += k;
  });
  if (s.trim()) L.push(s);
  return L.map((v) => v.trim());
}
// 末行只剩一两个字，就让上一行分几个下来；字号不为这个变小
function even(g, t, w, f) {
  let a = wrap(g, t, w, f);
  const n = a.length;
  if (n > 1) {
    for (let z = w; z > w * 0.66 && a[n - 1].length < 4; z -= 4) {
      const b = wrap(g, t, z, f);
      if (b.length > n) break;
      a = b;
    }
  }
  return a;
}
// 两边同一个字号：放得下的最大字号往下 3 号以内，挑总行数最少的
function fit(g, list, w, h, face) {
  let best;
  let last;
  let z0 = 0;
  for (let z = 19; z >= 10; z -= 0.5) {
    if (best && z < Math.max(15.5, z0 - 3)) break;
    const f = `500 ${z}px ${face}`;
    const l = list.map((t) => even(g, t, w, f));
    const lh = z * 1.4;
    const n = Math.max(...l.map((a) => a.length));
    const sum = l.reduce((s, a) => s + a.length, 0);
    last = { z, lh, l, sum };
    if (n * lh <= h && (n < 4 || z < 15.5) && l.every((a) => a.every((s) => pen.width(g, s, f) <= w + z * 0.8)) && (!best || sum < best.sum)) { best = last; z0 = z0 || z; }
  }
  return best || last;
}

/** 字的版面。T = 左边 N 句 + 右边每条一句；half 一半多宽，页面像素 */
function setType(g, T, mat, half, H, face) {
  const pad = { paper: 25, cyber: 20 }[mat] || 16;
  return Object.assign(fit(g, T, half - pad - 17, H - (mat === 'cyber' || mat === 'stardust' ? 26 : 14), face), { pad });
}

/** 字的贴图：左半边左边的话，右半边右边的话，一行一格。sh 是合上以后每行往茬口靠多少，靠上去一句话就接起来了 */
function atlas(make, T, N, mat, half, H, face) {
  const cw = Math.round(half * D);
  const h1 = H * D;
  const w = cw * 2;
  const h = h1 * Math.max(N, T.length - N);
  const m = make(w, h);
  const g = m.ctx;
  const F = setType(g, T, mat, half, H, face);
  const f = `500 ${F.z * D}px ${face}`;
  g.textBaseline = 'middle';
  g.fillStyle = 'rgb(255,255,255)';
  const sh = T.map((_, n) => {
    const r = n >= N;
    const l = F.l[n];
    const x = r ? cw + 19 * D : F.pad * D;
    const y = (r ? n - N : n) * h1 + h1 / 2 - ((l.length - 1) * F.lh * D) / 2;
    const mw = Math.max(0, ...l.map((t) => pen.width(g, t, f)));
    l.forEach((t, k) => pen.fill(g, t, x - (/^[「『（《“‘]/.test(t) ? F.z * D * 0.46 : 0), y + k * F.lh * D + F.z * 0.1, f));
    return r ? -7 * D : Math.max(0, cw - 17 * D - mw - x);
  });
  const d = g.getImageData(0, 0, w, h).data;   // 只有字，没有别的域名的图
  const a = new Float32Array(w * h);
  for (let i = 0; i < a.length; i += 1) a[i] = d[i * 4 + 3] / 255;
  const b = blur(a.slice(), w, h, mat === 'paper' ? 2 : 5, 2);
  const o = new Uint8Array(w * h * 2);
  for (let i = 0; i < a.length; i += 1) { o[i * 2] = a[i] * 255; o[i * 2 + 1] = Math.min(255, b[i] * (mat === 'paper' ? 300 : 480)); }
  m.canvas.width = 1;
  m.canvas.height = 1;
  return { data: o, w, h, cw, sh, F };
}

module.exports = { D, X0, edges, setType, atlas };
