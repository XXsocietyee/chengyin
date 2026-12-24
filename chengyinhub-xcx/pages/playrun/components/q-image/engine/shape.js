'use strict';
// 选图里的几何：摆图、认圈、理顺笔迹、坏掉时的水痕和碎块。纯函数，数值照搬原型 kinds/image/kind.js。
// 图 r = {x, y, w, h, a}：中心、半宽、半高、歪多少（弧度）。笔迹的点 = [x, y, 半粗]。
const { clamp, mix } = require('../../q-kit/u.js');

const TAU = Math.PI * 2;
const GAP = 30;

// 一行里的一格可以是一张，也可以是上下叠着的两张；所有摆法都算一遍，取最小那张也够大的
function layout(ar, y0, y1, W, dice) {
  const gap = dice ? 16 : GAP;
  const n = ar.length;
  const w = W - (dice ? 40 : 52);
  const hh = y1 - y0;
  const slim = (c) => 1 / (1 / ar[c[0]] + 1 / ar[c[1]]);
  const wide = (c, h) => (c.length === 1 ? h * ar[c[0]] : (h - gap) * slim(c));
  const fitRow = (r) => {
    let a = 0;
    let b = 0;
    r.forEach((c) => {
      const q = c.length === 1 ? ar[c[0]] : slim(c);
      a += q;
      if (c.length > 1) b += q * gap;
    });
    return Math.min(dice ? 1e4 : r.some((c) => c.length > 1) ? 390 : 330, (w - gap * (r.length - 1) + b) / a);
  };
  let best = null;
  const all = [];
  const judge = (rows) => {
    let hs = rows.map(fitRow);
    const sum = hs.reduce((a, b) => a + b, 0);
    const k = Math.min(1, (hh - gap * (rows.length - 1)) / sum);
    if (k <= 0) return;
    if (dice && k < 1) {      // 高不够：先收图大的那几行，让各行最小的那张一样大
      const f = rows.map((r, a) => Math.min(...r.map((c) => Math.min(...c.map((j) => wide(c, hs[a]) / Math.sqrt(ar[j]))))) / hs[a]);
      const at = (v) => hs.map((h, a) => Math.min(h, v / f[a]));
      let lo = 0;
      let hi = Math.max(...hs.map((h, a) => h * f[a]));
      for (let i = 0; i < 24; i += 1) { const v = (lo + hi) / 2; if (at(v).reduce((a, b) => a + b, 0) > hh - gap * (rows.length - 1)) hi = v; else lo = v; }
      hs = at(lo);
    } else hs = hs.map((h) => h * k);
    let least = 1e9;
    let small = 1e9;
    let total = 0;
    let bad = false;
    rows.forEach((r, a) => r.forEach((c) => {
      const ww = wide(c, hs[a]);
      c.forEach((j) => {
        const h = ww / ar[j];
        const q = Math.sqrt(ww * h);
        if (ww < 40 || h < 40) bad = true;
        least = Math.min(least, q, Math.min(ww, h) * 1.3);
        small = Math.min(small, q);
        total += q;
      });
    }));
    const score = least * 1.7 + total / n;
    const now = { score, least: small, lines: rows.reduce((s, r) => s + (r.some((c) => c.length > 1) ? 2 : 1), 0), rows, hs, sum: hs.reduce((a, b) => a + b, 0) + gap * (rows.length - 1) };
    if (dice) { if (!bad) all.push(now); } else if (!bad && (!best || score > best.score)) best = now;
  };
  const go = (i, rows) => {
    if (i === n) { judge(rows); return; }
    const row = (j, r) => {
      if (r.length) go(j, rows.concat([r]));
      if (r.length === 3) return;
      if (j < n) row(j + 1, r.concat([[j]]));
      if (j + 1 < n && rows.length < 3) row(j + 2, r.concat([[j, j + 1]]));
    };
    row(i, []);
  };
  go(0, []);
  // 开了掷骰的：取最小那张最大的；差不到一成的里头取行数少的
  const top = Math.max(...all.map((x) => x.least));
  all.filter((x) => x.least >= top * 0.9).forEach((x) => { if (!best || x.lines < best.lines || (x.lines === best.lines && x.least > best.least)) best = x; });
  if (!best) return ar.map((q, i) => ({ x: W / 2, y: y0 + (hh * (i + 0.5)) / n, w: w / 2, h: Math.max(16, hh / n / 2 - 8), a: 0 }));   // 屏幕矮得哪种都摆不下
  const out = [];
  let y = y0 + (hh - best.sum) * (dice ? 0.5 : 0.42);
  best.rows.forEach((r, a) => {
    const h = best.hs[a];
    let x = (W - r.reduce((s, c) => s + wide(c, h), gap * (r.length - 1))) / 2;
    r.forEach((c) => {
      const ww = wide(c, h);
      let yy = y;
      c.forEach((j) => {
        const z = ww / ar[j];
        out[j] = { x: x + ww / 2, y: yy + z / 2, w: ww / 2, h: z / 2, a: 0 };
        yy += z + gap;
      });
      x += ww + gap;
    });
    y += h + gap;
  });
  return out;
}
/** 图的宽比高跟占位的不一样：缩在那一格里，正中不动 */
const inBox = (c, ar) => { const w = Math.min(c.w, c.h * ar); return { ...c, w, h: w / ar }; };

function loc(r, p) {
  const x = p[0] - r.x;
  const y = p[1] - r.y;
  const c = Math.cos(r.a);
  const s = Math.sin(r.a);
  return [(x * c + y * s) / r.w, (-x * s + y * c) / r.h];
}
function out(r, X, Y) {
  const c = Math.cos(r.a);
  const s = Math.sin(r.a);
  return [r.x + X * c - Y * s, r.y + X * s + Y * c];
}
const ell = (r, p) => Math.hypot(...loc(r, p));
const hit = (R, p) => R.findIndex((r) => { const l = loc(r, p); return Math.abs(l[0]) <= 1 && Math.abs(l[1]) <= 1; });

// 笔的半粗：四种材料的笔不一样，走得越快越细
const nib = (m, v, k) => [2.7 - Math.min(0.7, v * 0.04), 3.7 - Math.min(1.9, v * 0.11) + Math.sin(k * 0.31) * 0.3, 2.9 + Math.sin(k * 0.7) * 0.35, 3.3][m];

// 这张图有多少落在圈里：一笔圈住两张不算答
function inside(r, P, from) {
  const A = P.slice(from);
  let n = 0;
  for (let u = -2; u <= 2; u += 1) {
    for (let v = -2; v <= 2; v += 1) {
      const [x, y] = out(r, u * 0.45 * r.w, v * 0.45 * r.h);
      let o = false;
      for (let i = 0, k = A.length - 1; i < A.length; k = i, i += 1) {
        if ((A[i][1] > y) !== (A[k][1] > y) && x < ((A[k][0] - A[i][0]) * (y - A[i][1])) / (A[k][1] - A[i][1]) + A[i][0]) o = !o;
      }
      if (o) n += 1;
    }
  }
  return n / 25;
}

const turn = (d) => (d > Math.PI ? d - TAU : d < -Math.PI ? d + TAU : d);

// 从最后一点往回数，绕着哪张图转够了 need 弧度。null 没有，-2 圈住了两张，{i, from} 是第几张、从第几点起
function loopOf(R, P, need, inner) {
  let got = null;
  let two = 0;
  R.forEach((r, i) => {
    let a = 0;
    let k = P.length - 1;
    let th = Math.atan2(P[k][1] - r.y, P[k][0] - r.x);
    let least = 9;
    let sum = 0;
    let c = 0;
    for (; k > 0 && Math.abs(a) < need; k -= 1) {
      const t2 = Math.atan2(P[k - 1][1] - r.y, P[k - 1][0] - r.x);
      a += turn(th - t2);
      th = t2;
      const e = ell(r, P[k]);
      least = Math.min(least, e);
      sum += e;
      c += 1;
    }
    if (Math.abs(a) >= need && least > inner) {
      two += 1;
      if (sum / c < 2.1) got = { i, from: k };
    }
  });
  if (two > 1) return -2;
  if (got && R.some((r, j) => j !== got.i && inside(r, P, got.from) > 0.3)) return -2;
  return got;
}

// 圈合上：把笔迹理顺，只留这一圈，接口处接好、多出一点尾巴
function tidy(P, r) {
  const Q = [];
  P.forEach((p) => {
    const q = Q[Q.length - 1];
    if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) > 4.5) Q.push(p.slice());
  });
  for (let w = 0; w < 2; w += 1) {
    for (let i = 1; i < Q.length - 1; i += 1) {
      Q[i][0] = Q[i][0] * 0.5 + (Q[i - 1][0] + Q[i + 1][0]) * 0.25;
      Q[i][1] = Q[i][1] * 0.5 + (Q[i - 1][1] + Q[i + 1][1]) * 0.25;
    }
  }
  const a = P[0];
  const b = P[P.length - 1];
  const pol = (p) => { const l = loc(r, p); return [Math.atan2(l[1], l[0]), Math.hypot(l[0], l[1])]; };
  const e = pol(Q[Q.length - 1]);
  const f = pol(a);
  let dir = 0;
  for (let i = 1; i < P.length; i += 1) dir += turn(pol(P[i])[0] - pol(P[i - 1])[0]);
  dir = dir < 0 ? -1 : 1;
  let go = ((((f[0] - e[0]) * dir) % TAU) + TAU) % TAU;
  if (go > 3) go -= TAU;
  if (go <= 0) {
    const cut = Math.max(8, Math.round(Q.length * 0.2));
    for (let i = 1; i <= Math.min(cut, Q.length); i += 1) {
      const z = Q[Q.length - i];
      const u = 1 - (i - 1) / cut;
      const h = u * u * (3 - 2 * u);
      z[0] += (a[0] - b[0]) * h;
      z[1] += (a[1] - b[1]) * h;
    }
  } else {
    const wd = Q[Q.length - 1][2];
    const k = Math.ceil((go * (r.w + r.h)) / 2 / 5);
    for (let i = 1; i <= k; i += 1) {
      const u = i / k;
      const th = e[0] + go * dir * u;
      const rr = mix(e[1], f[1], u * u * (3 - 2 * u));
      Q.push([...out(r, Math.cos(th) * rr * r.w, Math.sin(th) * rr * r.h), mix(wd, a[2], u)]);
    }
  }
  return Q;
}
// 每一点走到圈的哪里，0～1
function along(Q) {
  const len = [0];
  for (let i = 1; i < Q.length; i += 1) len[i] = len[i - 1] + Math.hypot(Q[i][0] - Q[i - 1][0], Q[i][1] - Q[i - 1][1]);
  const L = len[Q.length - 1] || 1;
  return len.map((v) => v / L);
}

// 自己绕第 i 张走一圈：示范、读屏点选、重进时摆回来都用它。within = [左, 右]：起笔顺着圈挪到这中间。edge 离图边多远
function ring(r, i, n, m, within, edge) {
  const pad = edge || 11;
  const P = [];
  const at = (a) => {
    const c = Math.cos(a);
    const s = Math.sin(a);
    const wb = 1 + (0.018 * Math.sin(a * 3 + i) + 0.012 * Math.sin(a * 5)) * (edge ? 0.5 : 1);
    return out(r, Math.sign(c) * Math.abs(c) ** 0.66 * (r.w + pad) * wb, Math.sign(s) * Math.abs(s) ** 0.66 * (r.h + pad) * wb);
  };
  let a0 = -2.2 + i * 0.4;
  for (let k = 0; within && k < 126 && (at(a0)[0] < within[0] || at(a0)[0] > within[1]); k += 1) a0 += 0.05;
  for (let k = 0; k <= n; k += 1) {
    const p = at(a0 + (k / n) * TAU);
    P.push([p[0] + (k / n) * 2.5, p[1] - (k / n) * 2.5, nib(m, 7 + 5 * Math.sin(k * 0.2), k)]);
  }
  return P;
}

// 纸本错了：水带着墨往下走。从圈上挑几处，下半圈多一些；粗细、长短、快慢各不相同
function drips(Q) {
  const o = [];
  let sd = Q[0][0] * 7.3 + Q[0][1] * 3.1;
  const r = () => { sd = Math.sin(sd * 12.9898 + 4.1) * 43758.5453; sd -= Math.floor(sd); return sd; };
  const ys = Q.map((p) => p[1]);
  const y0 = Math.min(...ys);
  const y1 = Math.max(...ys);
  for (let k = 0; k < 40 && o.length < 11; k += 1) {
    const p = Q[Math.floor(r() * Q.length)];
    const low = (p[1] - y0) / (y1 - y0);
    if (r() > 0.22 + low * 0.8 || o.some((d) => Math.abs(d.x - p[0]) < 9 + r() * 8)) continue;
    const b = r();
    o.push({ x: p[0], y: p[1], s: p[1], l: (low < 0.5 ? 20 : 14) + b * b * (low < 0.5 ? 46 : 62), w: 1 + b * 1.5, d: r() * 0.22, v: 1.5 + r() * 1.6, q: r() * 6 });
  }
  return o;
}
// 末世错了：石头上的圈断成长短不一的几截，各自歪着掉
function shards(Q) {
  const o = [];
  for (let i = 0, k = 0; i < Q.length - 2; k += 1) {
    const n = 2 + Math.floor(Math.abs(Math.sin(k * 12.9 + Q[0][0]) * 5));
    const P = Q.slice(i, i + n + 1);
    const cx = P.reduce((s, p) => s + p[0], 0) / P.length;
    const cy = P.reduce((s, p) => s + p[1], 0) / P.length;
    const a = Math.abs(Math.sin(k * 78.2 + 3));
    const b = Math.sin(k * 37.7 + 1);
    o.push({ c: [cx, cy], p: P.map((p) => [p[0] - cx, p[1] - cy, p[2]]), d: a * 0.34, vx: b * 26, w: b * 3.4, g: 260 + a * 260 });
    i += n;
  }
  return o;
}

// 对了以后镜头推到哪里。room 是图能用的高，top 是图的上沿；at 是推完以后图在哪
function closeUp(r, Q, W, top, room) {
  const c = Math.abs(Math.cos(r.a));
  const s = Math.abs(Math.sin(r.a));
  const ew = r.w * c + r.h * s + 6;
  const eh = r.w * s + r.h * c + 6;
  const xs = Q.map((p) => p[0]);
  const ys = Q.map((p) => p[1]);
  const x0 = Math.min(r.x - ew, Math.min(...xs) - 5);
  const x1 = Math.max(r.x + ew, Math.max(...xs) + 5);
  const y0 = Math.min(r.y - eh, Math.min(...ys) - 5);
  const y1 = Math.max(r.y + eh, Math.max(...ys) + 5);
  const w = x1 - x0;
  const h = y1 - y0;
  const z = Math.min((W - 36) / w, room / h, 2.6);
  const x = (W - w * z) / 2;
  return { z, x: x - x0 * z, y: top - y0 * z, at: { x, y: top, w: w * z, h: h * z } };
}

module.exports = { layout, inBox, loc, ell, hit, nib, inside, loopOf, tidy, along, ring, drips, shards, closeUp, clamp };
