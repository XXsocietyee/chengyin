// 排字和线的几何。照原型 kinds/sorting/kind.js 的 wrap / layout / pathOf / field / strips，
// 390 换成真实宽度 W。measure(font, text) → 宽，由外面给，node 里能测。
const { clamp, mix } = require('../q-kit/u.js');

const SIDE = 24; // 纸离屏幕两边
const D = 2; // 着色器里的单位：一个页面像素算 2
const NB = /^[，。、；：？！）」』”’》…,.;:?!)%]$/;
const NE = /[（「『“‘《(]/;

function wrap(measure, t, font, mw) {
  const width = (s) => measure(font, s);
  const run = (m) => {
    const L = [];
    let c = '';
    (t.match(/[A-Za-z0-9.\-–:/]+|[\s\S]/gu) || []).forEach((k) => {
      if (k === '\n') {
        L.push(c);
        c = '';
        return;
      }
      if (c && width(c + k) > m && !NB.test(k)) {
        let tail = '';
        if (NE.test(c.slice(-1)) && c.length > 1) {
          tail = c.slice(-1);
          c = c.slice(0, -1);
        }
        L.push(c);
        c = tail + k.replace(/^\s+$/, '');
      } else c += k;
      // 一整段英文数字比一行还长，只好在中间断开
      while (width(c) > m + 14 && c.length > 1 && !NB.test(c.slice(-1))) {
        let i = c.length - 1;
        while (i > 1 && width(c.slice(0, i)) > m) i -= 1;
        L.push(c.slice(0, i));
        c = c.slice(i);
      }
    });
    if (c) L.push(c);
    return L;
  };
  let L = run(mw);
  const n = L.length;
  let cut = null;
  if (n === 2 && t.indexOf('\n') < 0) {
    let best = Math.min(mw, width(t) * 0.64);
    for (let i = 3; i < t.length - 2; i += 1) {
      if (/[，。；：！？、,;]/.test(t[i - 1]) && !NB.test(t[i])) {
        const z = Math.max(width(t.slice(0, i)), width(t.slice(i)));
        if (z <= best) {
          best = z;
          cut = [t.slice(0, i), t.slice(i)];
        }
      }
    }
  }
  if (cut) L = cut;
  else if (n > 1) {
    for (let m = mw - 8; m > mw * 0.5; m -= 8) {
      const q = run(m);
      if (q.length > n) break;
      L = q;
    }
  }
  return { L, w: Math.min(mw + 20, Math.max(...L.map((s) => width(s.trim())))) };
}

const font = (w, s, face) => `${w} ${s}px ${face}`;
// 箱名比句子重一档。文楷在网页里只有一个粗细，写 600 画布会自己再描粗一圈
const heavy = (face) => (/WenKai/i.test(face) ? 500 : 600);
const lines = (a) => a.reduce((v, q) => v + q.L.length, 0);

// 一张纸：上面左右两个箱名，下面一条一条的句子，都居中。
// 先照原型的字号和行宽排；排不下就把字排宽、箱名缩小；再排不下（tall）就让纸比屏幕长，镜头跟着手走。
function sheet({ measure, W, face, names, items, top, bot }) {
  const n = items.length;
  const head = (hs) => {
    const hf = font(heavy(face), hs, face);
    const hl = names.map((t) => wrap(measure, t.replace(/\s*·\s*/g, '\n'), hf, (W - SIDE * 2) / 2 - 39));
    return { hs, hf, hl, hh: Math.max(...hl.map((h) => h.L.length)) * hs * 1.4 + 28 };
  };
  const first = n < 4 ? 20 : 18;
  let got = null;
  const seek = (h, from, to, widths, gm) => {
    for (let s = from; s >= to && !got; s -= 0.5) {
      widths.forEach((mw) => {
        if (got) return;
        const o = items.map((q) => wrap(measure, q.label, font(500, s, face), mw));
        const tot = lines(o) * s * 1.4;
        if (h.hh + tot + gm * (n + 1) <= bot - top) got = { ...h, s, o, tot };
      });
    }
  };
  seek(head(15), first, 13, [W - 158, W - 149], 21);
  if (!got) seek(head(13), 14, 12, [W - 130, W - 104], 15);
  const tall = !got;
  if (tall) {
    const s = 15;
    const o = items.map((q) => wrap(measure, q.label, font(500, s, face), W - 149));
    got = { ...head(14), s, o, tot: lines(o) * s * 1.4 };
  }
  const { hs, hf, hl, hh, s, o, tot } = got;
  const gap = tall ? 24 : Math.min(n < 4 ? 44 : 32, (bot - top - hh - tot) / (n + 0.8));
  let y = top + hh + gap * 0.35;
  const mid = W / 2;
  const rows = o.map((q, i) => {
    const h = q.L.length * s * 1.4;
    const r = { id: items[i].id, t: items[i].label, L: q.L, w: q.w, y0: y, y1: y + h, cx: mid, off: 0, side: 0, gx: mid, hot: 0, tb: 0 };
    y += h + gap;
    return r;
  });
  return { W, sl: SIDE, sr: W - SIDE, mid, top, bot: y - gap + Math.max(20, gap * 0.7), hh, rows, s, hf, hs, hl, face, gap, tall };
}

// 三类以上最后合成一张：一类一段，段和段之间用玩家自己划过的线隔开（横过来）
function strips({ measure, W, face, bins, items, placement, top, look, sigs, now }) {
  const kinds = bins.map((b) => items.filter((q) => placement[q.id] === b.id));
  const paper = look === 'paper';
  let s = 17;
  let y = 0;
  let rows = [];
  let heads = [];
  let cuts = [];
  for (; ; s -= 0.5) {
    y = top + 17;
    rows = [];
    heads = [];
    cuts = [];
    bins.forEach((b, k) => {
      if (!kinds[k].length) return;
      if (heads.length) {
        cuts.push([y + (paper ? 17 : 13), k - 1]);
        y += paper ? 48 : 41;
      }
      const h = wrap(measure, b.label, font(heavy(face), 15, face), W - 88);
      h.L.forEach((t, i) => heads.push([t, y + i * 21]));
      y += 6 + h.L.length * 21;
      kinds[k].forEach((q, i) => {
        const o = wrap(measure, q.label, font(500, s, face), W - 98);
        const t = o.L.length * s * 1.4;
        rows.push({ id: q.id, t: q.label, L: o.L, w: o.w, y0: y, y1: y + t, cx: SIDE + 20 + o.w / 2, off: 0, hot: 0, side: 0, gx: 0, tb: 0 });
        y += t + (i < kinds[k].length - 1 ? 11 : 0);
      });
    });
    if (y + 18 - top < 560 || s <= 12) break;
  }
  const L = { W, sl: SIDE, sr: W - SIDE, mid: W / 2, top, bot: y + 18, hh: 0, rows, s, face, hf: font(heavy(face), 15, face), hs: 15, hl: [], heads, tall: false };
  const wave = Array.from({ length: 61 }, (_, i) => W / 2 + Math.sin(i / 9) * 40);
  const paths = cuts.map(([at, k]) => {
    const v = sigs[k] || sigs[0] || wave;
    const m = v.slice().sort((a, b) => a - b);
    const lo = m[2];
    const R = Math.max(40, m[58] - lo);
    return v.map((q, i) => [mix(SIDE - 16, W - SIDE + 16, i / 60), at + 4 + clamp((q - lo) / R) * 18 - 9, now - 9, i / 60]);
  });
  return { L, paths };
}

// 手划过的路 → 圆角折线。每个点 [x, y, 什么时候划的, 到这里有多长]
function pathOf(G) {
  const { L, tip } = G;
  const R = L.rows;
  const P = [[L.mid, L.top - 12, 0], [L.mid, L.top + L.hh - 8, 0]];
  let i = 0;
  let r = null;
  for (; i < R.length; i += 1) {
    r = R[i];
    if (!r.side || (tip[1] <= r.y1 + 5 && !G.full)) break;
    P.push([r.gx, r.y0 - 5, r.tb], [r.gx, r.y1 + 5, r.tb + 0.06]);
  }
  if (tip[1] > P[P.length - 1][1] + 1) {
    r = R[i];
    if (r && r.side && tip[1] > r.y0 - 5) P.push([tip[0], r.y0 - 5, r.tb]);
    if (tip[1] > P[P.length - 1][1] + 1) P.push([tip[0], tip[1], G.now]);
  }
  const Q = [P[0]];
  for (i = 1; i < P.length - 1; i += 1) {
    const a = P[i - 1];
    const b = P[i];
    const c = P[i + 1];
    const la = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const lc = Math.hypot(c[0] - b[0], c[1] - b[1]);
    const k = Math.min(15, la / 2, lc / 2);
    if (k < 0.5) Q.push(b.slice());
    else {
      const p = [mix(b[0], a[0], k / la), mix(b[1], a[1], k / la)];
      const q = [mix(b[0], c[0], k / lc), mix(b[1], c[1], k / lc)];
      for (let j = 0; j <= 4; j += 1) {
        const z = j / 4;
        const o = 1 - z;
        Q.push([o * o * p[0] + 2 * o * z * b[0] + z * z * q[0], o * o * p[1] + 2 * o * z * b[1] + z * z * q[1], b[2]]);
      }
    }
  }
  Q.push(P[P.length - 1].slice());
  let s = 0;
  Q[0][3] = 0;
  for (i = 1; i < Q.length; i += 1) {
    s += Math.hypot(Q[i][0] - Q[i - 1][0], Q[i][1] - Q[i - 1][1]);
    Q[i][3] = s;
  }
  G.len = s || 1;
  G.path = Q;
  return Q;
}

// 线走到高度 y 时有多长
function lenAt(G, y) {
  const Q = G.path;
  for (let i = 1; i < Q.length; i += 1) {
    if (Q[i][1] >= y) {
      const d = Q[i][1] - Q[i - 1][1];
      return mix(Q[i - 1][3], Q[i][3], d > 0.01 ? clamp((y - Q[i - 1][1]) / d) : 1);
    }
  }
  return G.len;
}

// 这一轮的线，从上到下取 60 个横坐标，留给最后那张合成的纸
function sigOf(G) {
  const Q = pathOf(G);
  const out = [];
  let i = 1;
  for (let k = 0; k <= 60; k += 1) {
    const y = mix(G.L.top, G.L.bot, k / 60);
    while (i < Q.length - 1 && Q[i][1] < y) i += 1;
    const a = Q[i - 1];
    const b = Q[i];
    const d = b[1] - a[1];
    out.push(mix(a[0], b[0], d > 0.01 ? clamp((y - a[1]) / d) : 1));
  }
  return out;
}

// 着色器要的两张小图：离线多远、在线的哪一边、墨洇了多宽；远处再来一张粗的
function makeField(W, H) {
  const gw = Math.ceil(W * D / 4);
  const gh = Math.ceil(H * D / 4);
  const qw = Math.ceil(W * D / 16);
  const qh = Math.ceil(H * D / 16);
  return { gw, gh, qw, qh, near: new Uint8Array(gw * gh * 4), far: new Uint8Array(qw * qh * 2), dist: new Float32Array(gw * gh), ink: new Float32Array(gw * gh) };
}

function fillField(G, f, oy, paper) {
  const LS = G.paths || [pathOf(G)];
  const { gw, gh, qw, qh, near, far, dist, ink } = f;
  const so = paper ? 17 : 7;
  const SG = [];
  let grow = false;
  const total = Math.max(G.len || 1, G.maxLen || 0);
  G.maxLen = total;
  dist.fill(1e6);
  ink.fill(0);
  LS.forEach((Q) => {
    for (let i = 1; i < Q.length; i += 1) {
      const a = Q[i - 1];
      const b = Q[i];
      const ax = a[0] * D;
      const ay = (a[1] - oy) * D;
      const vx = b[0] * D - ax;
      const vy = (b[1] - oy) * D - ay;
      SG.push([ax, ay, vx, vy, vx * vx + vy * vy || 1, G.now - Math.max(a[2], b[2]), a[3], b[3]]);
    }
  });
  SG.forEach(([ax, ay, vx, vy, vv, age]) => {
    const wd = paper ? 9 + 17 * (1 - Math.exp(-Math.max(0, age) * 1.5)) : 9;
    const x0 = Math.max(0, (Math.min(ax, ax + vx) - 48) / 4 | 0);
    const x1 = Math.min(gw - 1, (Math.max(ax, ax + vx) + 48) / 4 | 0);
    const y0 = Math.max(0, (Math.min(ay, ay + vy) - 48) / 4 | 0);
    const y1 = Math.min(gh - 1, (Math.max(ay, ay + vy) + 48) / 4 | 0);
    if (paper && age < 2.6) grow = true;
    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) {
        const dx = x * 4 + 2 - ax;
        const dy = y * 4 + 2 - ay;
        const t = clamp((dx * vx + dy * vy) / vv);
        const d = Math.hypot(dx - vx * t, dy - vy * t);
        const k = y * gw + x;
        if (d < dist[k]) dist[k] = d;
        if (d < wd + so) {
          const m = Math.min(1, 1 - (d - wd + so) / so / 2);
          if (m > ink[k]) ink[k] = m;
        }
      }
    }
  });
  // 在线的哪一边：竖线数左边有几个交点，横线数上边有几个交点
  const H = !!G.paths;
  const u = H ? 0 : 1;
  const na = H ? gw : gh;
  const nb = H ? gh : gw;
  for (let j = 0; j < na; j += 1) {
    const cr = [];
    const at = (j * 4 + 2) / D + (H ? 0 : oy);
    LS.forEach((Q) => {
      for (let i = 1; i < Q.length; i += 1) {
        const a = Q[i - 1];
        const b = Q[i];
        if ((a[u] <= at) !== (b[u] <= at)) cr.push(a[1 - u] + (b[1 - u] - a[1 - u]) * (at - a[u]) / (b[u] - a[u]));
      }
      if (!H && at > Q[Q.length - 1][1]) cr.push(Q[Q.length - 1][0]);
    });
    for (let q = 0; q < nb; q += 1) {
      const X = (q * 4 + 2) / D + (H ? oy : 0);
      let n = 0;
      for (let i = 0; i < cr.length; i += 1) if (cr[i] < X) n += 1;
      const k = H ? q * gw + j : j * gw + q;
      const z = k * 4;
      const d = Math.min(32, dist[k]) * (n & 1 ? 1 : -1);
      near[z] = (d / 64 + 0.5) * 255;
      near[z + 1] = ink[k] * 255;
      near[z + 2] = Math.min(255, dist[k] * 7.96);
      near[z + 3] = n & 1 ? 255 : 0;
    }
  }
  for (let y = 0; y < qh; y += 1) {
    for (let x = 0; x < qw; x += 1) {
      const px = x * 16 + 8;
      const py = y * 16 + 8;
      let bd = 1e18;
      let bs = 0;
      for (let i = 0; i < SG.length; i += 1) {
        const g = SG[i];
        const t = clamp(((px - g[0]) * g[2] + (py - g[1]) * g[3]) / g[4]);
        const ex = px - g[0] - g[2] * t;
        const ey = py - g[1] - g[3] * t;
        const d = ex * ex + ey * ey;
        if (d < bd) {
          bd = d;
          bs = mix(g[6], g[7], t);
        }
      }
      const j = (y * qw + x) * 2;
      far[j] = Math.min(255, Math.sqrt(bd) / 400 * 255);
      far[j + 1] = Math.min(255, bs / total * 255);
    }
  }
  return grow;
}

module.exports = { SIDE, D, wrap, sheet, strips, pathOf, lenAt, sigOf, makeField, fillField };
