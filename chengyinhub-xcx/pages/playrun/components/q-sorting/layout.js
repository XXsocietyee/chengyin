// 排字和线的几何。照原型 kinds/sorting/kind.js 的 wrap / layout / pathOf / field / strips，
// 390 换成真实宽度 W。measure(font, text) → 宽，由外面给，node 里能测。
const { clamp, mix } = require('../q-kit/u.js');
const { lines: snap, SMALL } = require('../q-kit/break.js');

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

// 箱名画多大，照网页：px 字号，pitch 行距，fat 笔画加粗多少（文楷没有粗体），lit 往字色靠多少
const NAME = { px: 19, pitch: 21, fat: { paper: 0.5 }, lit: 0.5 };
/** 只换字：纸条高、句子、线照旧按 h 里那套小字算，最后一行停在原来的地方。放不下、会多出一行、或者会顶到纸边，就减半号 */
function plate(h, face, names, cut, mw, clear) {
  const m = Math.max(...h.hl.map((q) => q.L.length));
  const last = 19 + (m - 0.5) * h.hs * 1.4;
  for (let px = NAME.px; px > h.hs; px -= 0.5) {
    const hf = font(heavy(face), px, face);
    const hl = names.map((t) => cut(t, hf, mw));
    const pitch = m > 1 ? Math.min(NAME.pitch, (last - 11 - px / 2) / (m - 1)) : NAME.pitch;
    const ok = hl.every((q, k) => q.L.length <= h.hl[k].L.length && q.w <= Math.max(mw + 1, h.hl[k].w) && !(q.bad > h.hl[k].bad) && (!clear || clear(q.w, last + px * 0.42)));
    if (ok && pitch >= px * 1.1) return { px, hf, hl, pitch, y: last - (m - 1) * pitch };
  }
  return { px: h.hs, hf: h.hf, hl: h.hl, pitch: h.hs * 1.4, y: 19 + h.hs * 0.7 };
}

// 一张纸：上面左右两个箱名，下面一条一条的句子，都居中。
// 先照原型的字号和行宽排；排不下就把字排宽、箱名缩小；再排不下（tall）就让纸比屏幕长，镜头跟着手走。
// fold：屏幕最下面在纸上多高，小屏上纸比屏幕长时，让那里正好切在一条的半截
// look：390 起只有纸本的湿痕、末世的裂缝够得着箱名，碰到了才缩（用小屏那条 dodge）；星尘、城市的线细，碰不到，不动
const WIDE = ['paper', 'survival'];
function sheet({ measure, W, H, face, names, items, top, bot, fold, look, dice }) {
  const big = dice && items.length ? roomy({ measure, W, H, face, names, items, top, bot }) : null;
  if (big) return big;
  if (W < SMALL) return small({ measure, W, face, names, items, top, bot, fold });
  const n = items.length;
  const half = (W - SIDE * 2) / 2 - 39;
  const name = (t, f, mw) => wrap(measure, t.replace(/\s*·\s*/g, '\n'), f, mw);
  const head = (hs) => {
    const hf = font(heavy(face), hs, face);
    const hl = names.map((t) => name(t, hf, half));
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
  return { W, sl: SIDE, sr: W - SIDE, mid, top, bot: y - gap + Math.max(20, gap * 0.7), hh, rows, s, hf, hs, hl, nm: plate(got, face, names, name, half, WIDE.includes(look) && rows.length ? dodge(W, hh, { w: rows[0].w, y0: rows[0].y0 - top }, face) : null), face, gap, tall };
}

const EDGE = 28; // 开了掷骰的：字离纸边至少这么远
/** 开了掷骰的：字从 26 往下找一行放得下的，箱名和句子一样大，站在左右两半各自的正中；整张占空当的七成上下，中心在屏高 55%。
    放不下先收行距，再缩字；18 还放不下才折行、再小。实在不行回 null，照原来那套 */
function roomy({ measure, W, H, face, names, items, top, bot }) {
  const n = items.length;
  const inner = W / 2 - SIDE;
  const nw = inner - EDGE - 16;
  const cut = W < SMALL ? (t, f, mw) => {
    const r = snap(t, mw, (c) => measure(f, c), { hang: 6 });
    return Object.assign(r, { w: Math.max(...r.L.map((q) => measure(f, q))) });
  } : (t, f, mw) => wrap(measure, t, f, mw);
  const names2 = names.map((t) => t.replace(/\s*·\s*/g, '\n'));
  const room = bot - top;
  const pack = (s, wide, most, least, lh, thin) => {   // thin：又小又多的，天地也收窄
    const hf = font(heavy(face), s, face);
    const hl = names2.map((t) => t.split('\n').reduce((a, p) => { const q = cut(p, hf, nw); return { L: a.L.concat(q.L), w: Math.max(a.w, q.w), bad: a.bad + (q.bad || 0) }; }, { L: [], w: 0, bad: 0 }));
    if (s > 18 && hl.some((h, k) => h.L.length > Math.max(2, names2[k].split('\n').length) || h.bad)) return null;
    if (hl.some((h) => h.L.some((t) => measure(hf, t.trim()) > nw + 9))) return null;
    const o = items.map((q) => cut(q.label, font(500, s, face), wide));
    if (s > 18 && o.some((q) => q.L.length > 1)) return null;
    const pitch = s * 1.25;
    const head = thin ? 16 : 26;
    const hh = head + Math.max(...hl.map((h) => h.L.length)) * pitch + (thin ? 15 : 22);
    const tot = lines(o) * s * lh;
    const tall = (g) => hh + tot + g * (n - 0.65) + Math.max(thin ? 14 : EDGE, g * 0.7);
    if (tall(least) > room * most) return null;
    let gap = least;
    while (gap < 84 && tall(gap + 0.5) <= room * 0.78) gap += 0.5;
    return { s, lh, hf, hl, o, pitch, head, hh, gap, h: tall(gap) };
  };
  let got = null;
  for (let s = 26; s >= 13 && !got; s -= 0.5) {
    const wide = s > 18 ? W - 158 : W - 130;
    got = pack(s, wide, 0.92, 24, 1.4) || pack(s, wide, 1, W < SMALL ? LEAST : 21, 1.3);
  }
  for (let s = 15; s >= 13 && !got && W < SMALL; s -= 0.5) got = pack(s, W - 130, 1, 15, 1.3, true);
  if (!got) return null;
  const { s, lh, hf, hl, o, pitch, head, hh, gap, h } = got;
  const y0 = Math.round(Math.max(top, Math.min(bot - h, (H || bot + 58) * 0.55 - h / 2)));
  let y = y0 + hh + gap * 0.35;
  const rows = o.map((q, i) => {
    const z = q.L.length * s * lh;
    const r = { id: items[i].id, t: items[i].label, L: q.L, w: q.w, y0: y, y1: y + z, cx: W / 2, off: 0, side: 0, gx: W / 2, hot: 0, tb: 0 };
    y += z + gap;
    return r;
  });
  return { W, sl: SIDE, sr: W - SIDE, mid: W / 2, top: y0, bot: y0 + h, hh, rows, s, lh, hf, hs: s, hl, nm: { px: s, hf, hl, pitch, y: head + pitch / 2, mid: inner / 2, most: Math.max(...hl.map((q) => q.L.length)) }, face, gap, tall: false, air: Math.max(5, gap / 2 - 1), edge: EDGE };
}

/** 箱名离线近：线从正中拐向第一条旁边，箱名靠里的下角要让开它。湿痕比别的线宽 */
function dodge(W, hh, r, face) {
  const far = /WenKai/i.test(face) ? 17 : 11.5;
  const inner = W / 2 - SIDE;
  const push = Math.max(0, Math.min(62, inner - 17 - r.w / 2)); // 句子让开多少，和 model 的 push 一样
  const vx = (inner + r.w / 2 + 13 - push) / 2 - 8; // 和 model 的 lane 同一个位置
  const y0 = hh - 8;
  const vy = r.y0 - 5 - y0;
  return (w, y) => {
    const x = inner - 18 - w;
    const t = clamp((x * vx + (y - y0) * vy) / (vx * vx + vy * vy));
    return Math.hypot(x - vx * t, y - y0 - vy * t) >= far;
  };
}

const LEAST = 20; // 小屏上两条之间先守住这么多，不够就减字号
const DIP = 8.7; // 末世的裂缝最多往一边偏这么多；纸是 6.7，加上翻起来的毛边 9
/** 裂缝能抖多狠：两行字之间的空当，减掉两半合拢的、金子漫出来的，剩下的才给它抖 */
function calm(gap, s, lh, look) {
  const slip = clamp((gap - 14) / 18, 0.3, 1); // 石头两半上下错开 7 px，空当小就少错一点
  const room = gap / 2 - 1 + s * (lh - 0.94) / 2;
  const jag = look === 'paper' ? (room - 9) / 6.7 : (room - 7 * slip - 2.2) / DIP;
  return { slip, jag: clamp(jag, 0.2, 1) };
}

// 比 390 窄的屏：断行按词；先减字号，再减行距；空当守住 20；实在放不下，第一屏的底边切在一条的半截
function small({ measure, W, face, names, items, top, bot, fold }) {
  const n = items.length;
  const half = (W - SIDE * 2) / 2 - 39;
  const cut = (t, f, mw) => {
    const r = snap(t, mw, (c) => measure(f, c), { hang: 6 });
    return Object.assign(r, { w: Math.max(...r.L.map((q) => measure(f, q))) });
  };
  const head = (from) => {
    let best = null;
    for (let hs = from; hs >= 12; hs -= 0.5) {
      const hf = font(heavy(face), hs, face);
      const hl = names.map((t) => cut(t, hf, half));
      const off = hl.reduce((v, h) => v + h.bad * 4 + h.rough, 0);
      if (!best || off < best.off) best = { hs, hf, hl, off, hh: Math.max(...hl.map((h) => h.L.length)) * hs * 1.4 + 28 };
      if (!off) break;
    }
    return best;
  };
  let got = null;
  const set = (h, s, lh, mw) => {
    const o = items.map((q) => cut(q.label, font(500, s, face), mw));
    return { ...h, s, lh, o, tot: lines(o) * s * lh };
  };
  const seek = (h, from, to, lh, widths, least = LEAST) => {
    for (let s = from; s >= to && !got; s -= 0.5) {
      widths.forEach((mw) => {
        const g = got ? null : set(h, s, lh, mw);
        if (g && g.hh + g.tot + least * (n + 0.8) <= bot - top) got = g;
      });
    }
  };
  const h15 = head(15);
  const h13 = head(13);
  seek(h15, n < 4 ? 20 : 18, 14, 1.4, [W - 158, W - 149]);
  seek(h13, 14, 12, 1.4, [W - 130, W - 104]);
  seek(h13, 13, 12, 1.3, [W - 104]);
  seek(h13, 12.5, 12, 1.3, [W - 104], 15); // 差一点点就整张看得见：空当再让一点，裂缝跟着收小
  const tall = !got;
  if (tall) got = set(h13, 13, 1.35, W - 116);
  const { s, lh, o, hh, tot } = got;
  const put = (gap) => {
    let y = top + hh + gap * 0.35;
    const rows = o.map((q, i) => {
      const h = q.L.length * s * lh;
      const r = { id: items[i].id, t: items[i].label, L: q.L, w: q.w, y0: y, y1: y + h, cx: W / 2, off: 0, side: 0, gx: W / 2, hot: 0, tb: 0 };
      y += h + gap;
      return r;
    });
    return { rows, gap, bot: y - gap + Math.max(20, gap * 0.7) };
  };
  let P = put(Math.min(n < 4 ? 44 : 32, (bot - top - hh - tot) / (n + 0.8)));
  if (tall) {
    P = put(22);
    if (fold && P.bot > fold) {
      const far = (q) => Math.min(...q.rows.map((r) => Math.abs(mix(r.y0, r.y1, 0.75) - fold)));
      for (let gap = LEAST; gap <= 34; gap += 0.5) { const q = put(gap); if (far(q) < far(P) - 0.01) P = q; }
    }
  }
  return { W, sl: SIDE, sr: W - SIDE, mid: W / 2, top, bot: P.bot, hh, rows: P.rows, s, lh, hf: got.hf, hs: got.hs, hl: got.hl, nm: plate(got, face, names, cut, half, dodge(W, hh, { w: P.rows[0].w, y0: P.rows[0].y0 - top }, face)), face, gap: P.gap, tall, air: Math.max(5, P.gap / 2 - 1), fold: tall ? fold : 0 };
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
    const sway = W < SMALL ? 10 : 18; // 小屏上横着的线少起伏一点，不碰上下两行
    return v.map((q, i) => [mix(SIDE - 16, W - SIDE + 16, i / 60), at + 4 + clamp((q - lo) / R) * sway - sway / 2, now - 9, i / 60]);
  });
  return { L, paths };
}

// 手划过的路 → 圆角折线。每个点 [x, y, 什么时候划的, 到这里有多长]
function pathOf(G) {
  const { L, tip } = G;
  const R = L.rows;
  const P = [[L.mid, L.top - 12, 0], [L.mid, L.top + L.hh - 8, 0]];
  const air = L.air || 5; // 换边时线离上下两条各多远；小屏上走在空当正中间
  const over = (k) => R[k].y0 - (k ? air : 5);
  const under = (k) => (k < R.length - 1 ? Math.max(R[k].y1 + 5, Math.min(R[k].y1 + air, tip[1])) : R[k].y1 + 5);
  let i = 0;
  let r = null;
  for (; i < R.length; i += 1) {
    r = R[i];
    if (!r.side || (tip[1] <= r.y1 + 5 && !G.full)) break;
    P.push([r.gx, over(i), r.tb], [r.gx, under(i), r.tb + 0.06]);
  }
  if (tip[1] > P[P.length - 1][1] + 1) {
    r = R[i];
    if (r && r.side && tip[1] > r.y0 - 5) P.push([tip[0], over(i), r.tb]);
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

// CSS 的过渡曲线 三次贝塞尔 (a, b, c, d)。网页换纸用的是 CSS 过渡
function curve(a, b, c, d) {
  const at = (p, q, t) => 3 * (1 - t) * (1 - t) * t * p + 3 * (1 - t) * t * t * q + t * t * t;
  return (x) => {
    if (x <= 0 || x >= 1) return clamp(x);
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 20; i += 1) {
      const t = (lo + hi) / 2;
      if (at(a, c, t) < x) lo = t;
      else hi = t;
    }
    return at(b, d, lo);
  };
}

module.exports = { curve, SIDE, D, DIP, LEAST, NAME, calm, wrap, sheet, strips, pathOf, lenAt, sigOf, makeField, fillField };
