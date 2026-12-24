'use strict';
// 撕口的形状和两边的字，都变成贴图用的数组。搬自原型 kinds/match/kind.js 的 edges、wrap、fit、atlas。
const { mix, smooth, fb } = require('../../q-kit/u.js');
const { blur } = require('../../q-kit/mat.js');
const pen = require('../../q-kit/pen.js');
const { lines, SMALL } = require('../../q-kit/break.js');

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

const PAD = { paper: 25, cyber: 20 };   // 左边的字离纸边多远，别的 16
// 按词断行的排法：小屏都用它；灯牌有字探到灯管上时也用它。lw、rw 左右各多宽。小屏最小 13，13 也放不下才再小
function snug(g, T, N, mat, lw, rw, H, face, wide) {
  const pad = PAD[mat] || 16;
  const cyber = mat === 'cyber';
  const room = H - (cyber || mat === 'stardust' ? (wide ? 26 : 20) : 14);
  let best = null;
  let last = null;
  let z0 = 0;
  for (let z = 19; z >= 10; z -= 0.5) {
    if (best && (z < z0 - 2.5 || z < 13)) break;
    const f = `500 ${z}px ${face}`;
    const lh = z * (z < 15 && !wide ? 1.3 : 1.4);
    const r = T.map((t, i) => lines(t, i < N ? lw - pad - 17 : rw - 37, (c) => pen.width(g, c, f), { hang: cyber ? 0 : 6 }));
    const l = r.map((q) => q.L);
    const n = Math.max(...l.map((a) => a.length));
    const sum = l.reduce((s, a) => s + a.length, 0);
    const cost = r.reduce((s, q) => s + q.bad * 3 + q.rough * 0.6 + q.L.length, 0);
    const ok = n * lh <= room && (n < 4 || z < 15.5) && l.every((a, i) => a.every((s) => pen.width(g, s, f) <= (i < N ? lw - pad - 17 : rw - 37) + (cyber ? 0.6 : 7)));
    last = { z, lh, l, sum, cost, ok };
    if (ok && (!best || cost < best.cost)) { best = last; z0 = z0 || z; }
  }
  return best || last;
}
/** 小屏：茬口往字少的一边挪，换大一点的字。L 是 model.js 的 layout → 换过 xs、lw、rw 的 L */
function split(g, T, N, mat, L, w, face) {
  if (w >= SMALL) return L;
  let best = null;
  for (let d = 0; d <= L.sw * 0.22; d += 4) {
    [d, -d].forEach((x, i) => {
      if (i && !d) return;
      const lw = L.half - x;
      const F = snug(g, T, N, mat, lw, L.sw - lw, L.H, face);
      const score = F.z * (F.ok ? 1 : 0.2) - (F.cost / T.length) * 0.9 - d / 30;
      if (!best || score > best.score) best = { score, lw };
    });
  }
  return Object.assign({}, L, { xs: X0 + best.lw, lw: best.lw, rw: L.sw - best.lw });
}

/** 开了掷骰的：字从 26 往下找一行放得下的，到 18 还不行就折行，再不行先收行距再缩字，最小 13。字离纸边、茬口 28。放不下回 null */
function roomy(g, T, N, mat, lw, rw, H, face, k) {
  const edge = 28 * k, room = H - (mat === 'cyber' ? 30 : 20), mw = (i) => (i < N ? lw : rw) - edge * 2;
  const set = (z, lh, most) => {
    const f = `500 ${z}px ${face}`, r = T.map((t, i) => lines(t, mw(i), (c) => pen.width(g, c, f), { hang: mat === 'cyber' ? 0 : 6 })), l = r.map((q) => q.L), n = Math.max(...l.map((a) => a.length));
    const ok = n <= most && n * lh * z <= room && l.every((a, i) => a.every((s) => pen.width(g, s, f) <= mw(i) + (mat === 'cyber' ? 0.6 : 7)));
    return ok ? { z, lh: z * lh, l, mid: true, bad: r.reduce((s, q) => s + q.bad, 0) } : null;
  };
  for (let z = 26; z >= 18; z -= 0.5) { const a = set(z, 1.4, 1); if (a) return a; }
  let last = null;
  for (let most = 2; most < 5; most += 1) for (let z = 24; z >= 18; z -= 0.5) { const a = set(z, 1.35, most) || set(z, 1.2, most); if (a && !a.bad) return a; last = last || a; }
  for (let z = 17.5; z >= 13 && !last; z -= 0.5) last = set(z, 1.35, 6) || set(z, 1.2, 6);
  return last;
}

/** 字的版面。T = 左边 N 句 + 右边每条一句；half 一半多宽，页面像素；side = {N, lw, rw} 左右不一样宽时给 */
function setType(g, T, mat, half, H, face, side) {
  const pad = PAD[mat] || 16;
  const big = side && side.big && roomy(g, T, side.N, mat, side.lw, side.rw, H, face, side.big);
  if (big) return Object.assign(big, { pad });
  if (side && side.small) return Object.assign(snug(g, T, side.N, mat, side.lw, side.rw, H, face), { pad });
  const F = fit(g, T, half - pad - 17, H - (mat === 'cyber' || mat === 'stardust' ? 26 : 14), face);
  // 灯牌的字四面都有灯管，行尾的标点也要收在里面
  if (mat === 'cyber' && side && F.l.some((a) => a.some((s) => pen.width(g, s, `500 ${F.z}px ${face}`) > half - pad - 17 + 0.6))) return Object.assign(snug(g, T, side.N, mat, half, half, H, face, true), { pad });
  return Object.assign(F, { pad });
}

/** 字的贴图：左半边左边的话，右半边右边的话，一行一格。sh 是合上以后每行往茬口靠多少，靠上去一句话就接起来了 */
function atlas(make, T, N, mat, half, H, face, side) {
  const { lw, rw } = side || { lw: half, rw: half };
  const cw = Math.round(Math.max(lw, rw) * D);   // 两格一样宽，左边窄的时候右头空着
  const h1 = H * D;
  const w = cw * 2;
  const h = h1 * Math.max(N, T.length - N);
  const m = make(w, h);
  const g = m.ctx;
  const F = setType(g, T, mat, half, H, face, side);
  const f = `500 ${F.z * D}px ${face}`;
  g.textBaseline = 'middle';
  g.fillStyle = 'rgb(255,255,255)';
  const sh = T.map((_, n) => {
    const r = n >= N;
    const l = F.l[n];
    const ws = l.map((t) => pen.width(g, t, f));
    const mw = Math.max(0, ...ws);
    const x = F.mid ? (r ? cw : 0) + (Math.round((r ? rw : lw) * D) - mw) / 2 : r ? cw + 19 * D : F.pad * D;   // mid：在自己那半张里居中
    const y = (r ? n - N : n) * h1 + h1 / 2 - ((l.length - 1) * F.lh * D) / 2;
    l.forEach((t, k) => pen.fill(g, t, x + (F.mid ? (mw - ws[k]) / 2 : 0) - (mat !== 'cyber' && /^[「『（《“‘]/.test(t) ? F.z * D * 0.46 : 0), y + k * F.lh * D + F.z * 0.1, f));
    return r ? -7 * D - (x - cw - 19 * D) : Math.max(0, Math.round(lw * D) - 17 * D - mw - x);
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

module.exports = { D, X0, edges, setType, split, atlas };
