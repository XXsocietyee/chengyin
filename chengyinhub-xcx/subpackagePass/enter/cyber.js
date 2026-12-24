'use strict'
/* 进场 · 城市：票从中间推开，是一条夜里的巷子，阿蓬在路灯下等。照搬网页 in-cyber.js（f261f5df），镜头的路、时间、光一处没改。
   票夹这一页和门后的街是同一个世界，单位是米：x 右、y 往里、z 高；原点是落地时脚下那一点，眼睛一直离地 1.6 米。票立在 y = -DW，门一开街就是干净的，只有街尽头那三栋从路面上掀起来。
   前半（票夹页）和后半（游戏页）各一块画布。HAND 那一刻两边画的是同一格：门框刚好全部出画，满屏是巷子。

   不碰 wx。front / cover / back 都是异步的，重活切小块，每块之间等 o.rest()：
     o = {gl, w, h, dpr, make(w, h) 离屏 2D 画布, rest() 让一帧, page, die, buddy, 可选 q 从第几档起、low 省内存、now() 钟、col 配色 {bg, ink, ac, ac2}、pal}
     page  = {canvas 整屏的票夹画, boxes: [{id, x, y, w, h, r?}]}，card0 是正中那张票，card1 左，card2 右；后半只看 card0 的位置
     die   = {img, near: [x, y, 宽, 高], far: [x, y, 宽, 高]}，掷骰那一屏的两颗，框是 0 到 1；或 {img, cut(第几颗, 横, 底, 宽, 高) → 框, whole(第几颗) → 整块的 [横, 底, 宽, 高]}；没有就不画骰子
     buddy = {img}，阿蓬待机那张，八列四行；没有就不画它
   front → {draw(t, 现在), grade(第几档), off(drop)}；back → {draw(t, 现在), wait(过了几毫秒), grade, off()}。计时、换页、降档归 run.js。
   雨跟着 t 走，不跟真的钟：盖布、前半最后一格、后半第一格才是同一场雨。t 停着的时候（等底下那一屏）雨照下。 */
const { clamp, mix, sm, slicer } = require('./cyber-math.js')
const Cells = require('./pet-cells.js')
const { open, town, TT, LV, QUAL } = require('./cyber-gl.js')
const HAND = 2370, BASE = 4160, HOLD = Math.round(.704 * BASE), LAND = .86 * BASE, MS = TT.melt[1], SLICE = 8;
const FT = 64 / 330 /* 阿蓬的方格 560，脚底离格子底 64 */, U = 1 / 6, EYE = 1.6, DW = 36, NEAR = 2.2, DP = 30 /* 门多厚，页面像素 */;
const COL = {bg: [.0196, .0235, .0314], ink: [.9, .95, 1], ac: [.5, .9, 1], ac2: [1, .3, .7]};
const DOOR = {glow: .50, siz: .34, night: .95, clear: 10, rain: .9, fog: .011}; /* 站在门口看巷子的光、雾、雨：前半一直是它，后半从它起步 */
const out2 = u => 1 - (1 - u) * (1 - u), lin = u => u;
const keys = P => t => { if (t <= P[0][0]) return P[0][1]; for (let i = 1; i < P.length; i++) if (t <= P[i][0]) return mix(P[i - 1][1], P[i][1], (P[i][2] || lin)((t - P[i - 1][0]) / (P[i][0] - P[i - 1][0]))); return P[P.length - 1][1]; };
const ticker = o => slicer(o.rest, o.now || Date.now, SLICE);

/* 街和料：跟屏幕、跟票都没关系，票夹算一次，游戏页接着用 */
let kit = null, live = null;
const drop = () => { kit = null; };
function ready(o, tick) {
  const size = o.low ? 256 : 512; if (kit && kit.size === size) return kit.p;
  const me = kit = { size, p: null }; me.p = (async () => { const M = await require('./cyber-town.js').street({ tick }), mats = await require('./cyber-mat.js').paintMat({ make: o.make, tick, size }); return { M, mats }; })(); me.p.catch(() => { if (kit === me) kit = null; }); return me.p;
}

/* 票在哪。没给就按网页票夹的位置 */
const box = (page, id) => page && page.boxes ? page.boxes.find(b => b.id === id) : null;
const ticket = o => { const b = box(o.page, 'card0'); if (b) return {x: b.x, y: b.y, w: b.w, h: b.h, r: b.r || b.w * 54 / 577}; const w = Math.min(300, 300 * o.w / 390, (o.h - 248) / 1.5), h = w * 1.5; return {x: (o.w - w) / 2, y: Math.min(Math.max(o.h / 2 - h * .478, 148), o.h - h - 100), w, h, r: 28 * w / 300}; };
const colors = o => { const c = Object.assign({}, COL, o.col); c.lit = c.lit || c.ink.map((x, i) => x + (c.ac2[i] - x) * .3); return c; };

/* ---------- 走的路：前后两段共用一条，只跟屏幕大小和票的位置有关。返回眼睛的 y ---------- */
function path(o) {
  const W = o.w, HH = o.h, dpr = o.dpr, tk = ticket(o), F0 = 603 * Math.max(.72, HH / 844), sn = v => Math.round(v * dpr) / dpr, top = sn(tk.y) - HH / 2, bot = top + sn(tk.h), pm = bot / EYE /* 一米多少像素：票底正好踩在地上 */, D0 = F0 / pm, y0 = -DW + DP / pm;
  const out = Math.min(-2 * top / HH, 2 * bot / HH, 224 / W) * D0 - DP / pm - .01; /* 离门这么近，门框四边（连厚度）刚好全部出画 */
  const near = t => { const q = clamp((t - 760) / (TT.door - 760), 0, 1); return mix(D0, NEAR, q * q * (1.6 - .6 * q)); }, Y0 = -DW - NEAR + .18, walk = t => Y0 * Math.pow(1 - Math.pow(clamp((t - TT.back) / (TT.rest - TT.back), 0, 1), 1.9), 2.9);
  /* 迈出门：先匀着加快，到 HAND 门框正好出完；再从那一刻的位置、速度、快慢变化，接到走近那段的位置、速度、快慢变化上 */
  const a = TT.pass, b = HAND, e = TT.stride, d = (f, t) => (f(t + 1) - f(t - 1)) / 2, S = b - a, L = e - b, p0 = -DW - near(a), v0 = -d(near, a), p1 = -DW - out, acc = 2 * (p1 - p0 - v0 * S) / S / S, v1 = v0 + acc * S, p2 = walk(e), v2 = d(walk, e), a2 = walk(e + 1) - 2 * walk(e) + walk(e - 1);
  const h_ = p2 - p1 - v1 * L - acc * L * L / 2, hv = (v2 - v1 - acc * L) * L, ha = (a2 - acc) * L * L, k3 = 10 * h_ - 4 * hv + ha / 2, k4 = -15 * h_ + 7 * hv - ha, k5 = 6 * h_ - 3 * hv + ha / 2;
  return {tk, F0, top, bot, pm, D0, y0, out, at(t) { if (t <= a) return -DW - near(t); if (t <= b) { const x = t - a; return p0 + v0 * x + acc * x * x / 2; } if (t < e) { const x = t - b, u = x / L; return p1 + v1 * x + acc * x * x / 2 + u * u * u * (k3 + u * (k4 + u * k5)); } return walk(t); }};
}

/* ---------- 把票夹那一张画拆开：底、票、几小块 ---------- */
async function pieces(o, tk, tick) {
  const cv = o.page.canvas, w = cv.width, h = cv.height, k = w / o.w, g = cv.getContext('2d'), P = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y += 96) { const n = Math.min(96, h - y); P.set(g.getImageData(0, y, w, n).data, y * w * 4); await tick(); }
  const px = b => { const x = clamp(Math.floor(b.x * k), 0, w), y = clamp(Math.floor(b.y * k), 0, h); return {x, y, w: clamp(Math.ceil((b.x + b.w) * k), 0, w) - x, h: clamp(Math.ceil((b.y + b.h) * k), 0, h) - y}; };
  const gp = Math.max(0, (o.w - tk.w) / 2), side = x => ({x, y: tk.y - 14, w: gp, h: tk.h + 28}), pad = (b, n) => ({x: b.x - n, y: b.y - n, w: b.w + 2 * n, h: b.h + 2 * n});
  /* [哪一块, 框, 实心的, 迎光的参数, 影子多长, 往哪推（跟门缝开多宽走）]。数都是网页的 */
  const L = [], add = (id, b, full, a, sh, mv) => { const r = b && px(b); if (r && r.w > 1 && r.h > 1) L.push({id, r, full, a, sh, mv}); }, up = [0, -.10, -.30], down = [0, 0, .34];
  if (box(o.page, 'card1')) add('left', side(0), 1, [1, 1.1], 30, [20, -.10, 0]); if (box(o.page, 'card2')) add('right', side(o.w - gp), 1, [1, 1.1], 30, [-20, .10, 0]);
  const t = box(o.page, 'title'), bk = box(o.page, 'back'), ln = box(o.page, 'line'), go = box(o.page, 'go'); t && add('title', t, 0, [1.6, 0], 34, up); bk && add('back', bk, 0, [1.6, 0], 34, up); ln && add('line', ln, 0, [1.6, 0], 34, down); go && add('go', pad(go, 4), 1, [1.5, .5], 46, [0, 0, .34, 26]);
  /* 底：把上面这几块和票抹掉，用四周的颜色补上。底是糊开的封面，补得出来 */
  const B = P.slice(), hole = [...L.filter(q => q.id !== 'left' && q.id !== 'right').map(q => q.r), px(pad(tk, 1))];
  /* 两侧的票被镜面拉弯了，形状不照算：从挨着正中那张的一侧往外找，颜色一跳就是它的边；一行一行再取中间数，边才顺 */
  for (const q of L) {
    if (q.id !== 'left' && q.id !== 'right') continue; const r = q.r, s = q.id === 'left' ? -1 : 1, x0 = s < 0 ? r.x + r.w - 3 : r.x + 2, n = r.w - 5, E = new Int16Array(r.h).fill(-1);
    for (let y = 0; y < r.h; y++) { if ((y & 15) === 0) await tick(); for (let i = 0; i < n; i++) { const a = ((r.y + y) * w + x0 + s * i) * 4, b = a + s * 8; if (Math.abs(P[a] - P[b]) + Math.abs(P[a + 1] - P[b + 1]) + Math.abs(P[a + 2] - P[b + 2]) > 30) { E[y] = i + 1; break; } } }
    /* 那条边是往里鼓的一道弧，上下对称：取两头里靠外的，再绷一道凸的线，找错的行就被绷过去了 */
    const H = [], cy = Math.round((tk.y + tk.h / 2) * k) - r.y; for (let y = 0; y < r.h; y++) { const m = 2 * cy - y, a = E[y], b = m >= 0 && m < r.h ? E[m] : -1, e = a < 0 ? b : b < 0 ? a : Math.min(a, b); if (e < 0) continue; while (H.length > 1) { const [p, c] = H.slice(-2); if ((c[1] - p[1]) * (y - p[0]) >= (e - p[1]) * (c[0] - p[0])) H.pop(); else break; } H.push([y, e]); }
    q.edge = new Float32Array(r.h).fill(-1); for (let i = 1; i < H.length; i++) for (let y = H[i - 1][0]; y <= H[i][0]; y++) q.edge[y] = mix(H[i - 1][1], H[i][1], (y - H[i - 1][0]) / (H[i][0] - H[i - 1][0]));
    for (let y = 0; y < r.h; y++) { const e = q.edge[y]; if (e < 0) continue; const o_ = (r.y + y) * w, c = (o_ + x0 + s * Math.max(0, Math.floor(e) - 4)) * 4; for (let x = x0 + s * Math.max(0, Math.floor(e) - 2); x >= r.x && x < r.x + r.w; x += s) { const d = (o_ + x) * 4; B[d] = P[c]; B[d + 1] = P[c + 1]; B[d + 2] = P[c + 2]; } }
    await tick();
  }
  for (const r of hole) for (let y = r.y; y < r.y + r.h; y++) {
    if ((y & 15) === 0) await tick(); const l = r.x > 0 ? r.x - 1 : -1, rr = r.x + r.w < w ? r.x + r.w : -1, tp = r.y > 0 ? r.y - 1 : r.y + r.h, bt = r.y + r.h < h ? r.y + r.h : r.y - 1, v = (y - r.y + 1) / (r.h + 1);
    for (let x = r.x; x < r.x + r.w; x++) { const o_ = (y * w + x) * 4, u = (x - r.x + 1) / (r.w + 1), a = (tp * w + x) * 4, b = (bt * w + x) * 4, side_ = l >= 0 && rr >= 0 && r.w < w * .5, c = (y * w + l) * 4, d = (y * w + rr) * 4; for (let i = 0; i < 3; i++) { const q = B[a + i] * (1 - v) + B[b + i] * v; B[o_ + i] = side_ ? (q + B[c + i] * (1 - u) + B[d + i] * u) / 2 : q; } }
  }
  /* 每块抠出来：底上叠回去还是原样，一个像素不差；抠得准不准只影响它被推走以后 */
  for (const q of L) {
    const r = q.r, D = q.d = new Uint8Array(r.w * r.h * 4), A = new Float32Array(r.w);
    for (let y = 0; y < r.h; y++) {
      if ((y & 15) === 0) await tick(); let a0 = -1, a1 = -1;
      for (let x = 0; x < r.w; x++) { const s = ((r.y + y) * w + r.x + x) * 4; let a = 0, m = 0; for (let i = 0; i < 3; i++) { const c = P[s + i], b = B[s + i]; a = Math.max(a, c > b ? (c - b) / (255 - b) : b ? (b - c) / b : 0); m = Math.max(m, Math.abs(c - b)); } A[x] = m < 2 ? 0 : a; if (m > 9) { if (a0 < 0) a0 = x; a1 = x; } }
      if (q.edge) { const e = q.edge[y], s = q.id === 'left' ? r.w - 3 - e : 2 + e; for (let x = 0; x < r.w; x++) A[x] = e < 0 ? 0 : q.id === 'left' ? clamp(s - x + .5, 0, 1) : clamp(x - s + .5, 0, 1); } else if (q.full && a0 >= 0) for (let x = a0 + 1; x < a1; x++) A[x] = 1;
      for (let x = 0; x < r.w; x++) { const s = ((r.y + y) * w + r.x + x) * 4, d = (y * r.w + x) * 4, a = A[x]; for (let i = 0; i < 3; i++) D[d + i] = clamp(Math.round(P[s + i] - (1 - a) * B[s + i]), 0, 255); D[d + 3] = Math.round(a * 255); }
    }
    q.rect = [r.x / k - o.w / 2, r.y / k - o.h / 2, r.w / k, r.h / k];
  }
  /* 左右两边都落在整格上，第一格才不糊 */ const odd = w % 2, fw = 2 * Math.round((tk.w * k - odd) / 2) + odd, f = {x: (w - fw) / 2, y: Math.round(tk.y * k), w: fw, h: Math.round(tk.h * k)}, face = g.getImageData(f.x, f.y, f.w, f.h).data; await tick();
  return {w, h, base: B, bits: L, face: {w: f.w, h: f.h, d: new Uint8Array(face.buffer, face.byteOffset, face.byteLength)}};
}

/* 两扇门：正面一张、朝缝的一条厚边；再加门洞上下两条 */
const leaf = (K, hw, top, bot) => { const V = [], f = (p, uv, ty, s) => { for (const k of [0, 1, 2, 0, 2, 3]) V.push(...p[k], ...uv[k], ty, s); }; for (const s of [-1, 1]) { const x0 = s < 0 ? -hw : 0, x1 = s < 0 ? 0 : hw, u0 = s < 0 ? 0 : .5, u1 = s < 0 ? .5 : 1; f([[x0, top, 0], [x1, top, 0], [x1, bot, 0], [x0, bot, 0]], [[u0, 0], [u1, 0], [u1, 1], [u0, 1]], 0, s); f([[0, top, 0], [0, bot, 0], [0, bot, -DP], [0, top, -DP]], [[DP, 0], [DP, 1], [DP, 1], [DP, 0]], 1, s); } for (const [y, t] of [[top, 2], [bot, 3]]) f([[-hw, y, 0], [hw, y, 0], [hw, y, -DP], [-hw, y, -DP]], [[DP, 0], [DP, 1], [DP, 1], [DP, 0]], t, 0); K.own('lef', new Float32Array(V)); };

const grader = X => g => { X.q = clamp(g, X.q, QUAL.length - 1); X.K.size(QUAL[X.q].size); }; /* 只降不升 */
const TOWN = ['sky', 'bld', 'gnd', 'rai', 'glo', 'cpy'];
const flatFloor = (gl, col, F0) => z => { gl.uniform1f(z.neon, 0); gl.uniform3f(z.ac, ...col.ac); gl.uniform3f(z.ac2, ...col.ac2); gl.uniform3f(z.ink, ...col.ink); gl.uniform3f(z.lit, ...col.lit); gl.uniform1f(z.pool, 0); gl.uniform1f(z.uDa, 0); gl.uniform1f(z.uF0, F0); gl.uniform4f(z.uD1, 0, 0, .001, 0); gl.uniform4f(z.uD2, 0, 0, .001, 0); gl.uniform2f(z.p1, 0, 999); gl.uniform2f(z.p2, 0, 999); gl.uniform3f(z.dc, 0, 0, 0); };

/* ---------- 前半段：票夹页，到门框全部出画为止 ---------- */
async function front(o) {
  const tick = ticker(o), { M, mats } = await ready(o, tick), R = path(o), { tk, F0, top, bot, pm, D0, y0, out, at } = R, W = o.w, HH = o.h, col = colors(o), gl = o.gl, C = o.page && o.page.canvas ? await pieces(o, tk, tick) : null;
  const K = await open(o, C ? [...TOWN, 'pag', 'lef', 'flo'] : TOWN, M, mats, tick), X = {q: o.q || 0, K}, hw = (C ? C.face.w / C.w * W : tk.w) / 2, floor = flatFloor(gl, col, F0);
  let base = null, bits = [];
  if (C) { leaf(K, hw, top, bot); base = K.tex(C.w, C.h, C.base); await tick(); K.face = K.tex(C.face.w, C.face.h, C.face.d); await tick(); for (const b of C.bits) { b.t = K.tex(b.r.w, b.r.h, b.d, true); b.d = null; await tick(); } bits = C.bits; C.base = C.face = null; }
  const under = bits.filter(b => b.id !== 'left' && b.id !== 'right'), over = bits.filter(b => b.id === 'left' || b.id === 'right');
  const gapAt = t => t < TT.open ? 1.7 * sm(0, TT.open, t) + .25 * sm(0, 90, t) : 1.95 + 110 * Math.pow(sm(TT.open - 60, 1980, t), 1.25), pow = keys([[0, 0], [70, .35], [130, .2], [TT.open, 1, out2], [1300, 1.2], [2100, 1.3]]);
  X.q && K.size(QUAL[X.q].size);
  const draw = (t, now, idle) => {
    if (K.dead) return; K.clear(); if (t < 1) return; t = Math.min(t, HAND); const n = t + (idle || 0), g = gapAt(t), D = -DW - at(t), I = pow(t), e = [0, -DW - D, EYE], P = [2 * F0 / W, 2 * F0 / HH, 0, 0], F = [g, pm, EYE, -DW], s = D0 / D, page = C && D > out; let z;
    town(K, M, {e, P, f: F0, G: [DOOR.glow, mix(.24, DOOR.siz, sm(500, 2000, t)), DOOR.night, D + DOOR.clear], N: 0, t, n, q: X.q, col, y0, st: 1, rain: DOOR.rain * sm(250, 800, t), fog: DOOR.fog, floor, hole: page ? [.5 - g * s / W, .5 - bot * s / HH, .5 + g * s / W, .5 - top * s / HH] : null});
    if (!page) return; /* 门框全部出画了，只剩巷子 */
    const W4 = [g, I, mix(1, .50, sm(0, 400, t)), 1];
    const pg = (r, m, tx, mv, up) => { z = K.set(mv ? 'bit' : 'pag'); gl.uniform4f(z.uQ, r[0], r[1], r[2], r[3]); gl.uniform4f(z.uK, hw, top, bot, tk.r); gl.uniform4f(z.uF, F[0], F[1], F[2], F[3]); gl.uniform4f(z.uW, W4[0], W4[1], W4[2], W4[3]); gl.uniform4f(z.uM, m[0], m[1], m[2], m[3]); gl.uniform2f(z.uHf, W / 2, HH / 2); if (mv) { const l = up ? 0 : sm(2, 30, g); gl.uniform3f(z.uO, g * mv[1], g * mv[2], up || 1); gl.uniform2f(z.uTi, l * mv[0], l * (mv[3] || 0)); } else { gl.uniform3f(z.uO, 0, 0, 0); gl.uniform2f(z.uTi, 0, 0); } gl.uniform1f(z.uLf, mv ? 1 : 0); gl.bindTexture(gl.TEXTURE_2D, tx); K.run(mv ? 'bit' : 'pag'); };
    const shade = b => { const q = b.sh + 6, r = b.rect; pg([r[0] - q, r[1] - q, r[2] + 2 * q, r[3] + 2 * q], [2, b.sh, q, q], b.t, b.mv, .5); }, put = b => pg(b.rect, [1, b.a[0], b.a[1], 0], b.t, b.mv);
    pg([-W / 2 - 60, -HH / 2 - 40, W + 120, HH + 80], [0, 0, 0, 0], base); gl.disable(gl.DEPTH_TEST); under.forEach(shade); under.forEach(put);
    z = K.set('lef'); gl.uniform4f(z.uF, F[0], F[1], F[2], F[3]); gl.uniform4f(z.uK, hw, top, bot, tk.r); gl.uniform4f(z.uW, W4[0], W4[1], W4[2], W4[3]); gl.uniform1f(z.uAa, K.dpr * s); gl.bindTexture(gl.TEXTURE_2D, K.face); for (const [a, n] of [[24, 12], [6, 6], [18, 6], [0, 6], [12, 6]]) K.tri(gl.TRIANGLES, a, n);
    over.forEach(shade); over.forEach(put);
    z = K.use('flo'); gl.uniform3f(z.uLt, LV[0], LV[1], LV[2]); gl.uniform2f(z.uHf, W / 2, HH / 2); gl.uniform4f(z.uD, g * s, top * s, bot * s, I * (1 - .55 * sm(600, 1500, t))); gl.uniform1f(z.uZ, 1.1 * (1 - sm(400, 900, t))); K.run('flo'); gl.enable(gl.DEPTH_TEST);
  };
  draw(1200); await tick(); draw(HAND); await tick(); K.clear();
  if (o.buddy && Cells.fits(gl, o.buddy)) await Cells.cut(o.buddy, o.make, o.rest); /* 前半不画阿蓬，只替游戏页先裁好 */
  const me = {draw, grade: grader(X), get q() { return X.q; }, get stat() { return K.stat; }, slice: tick.stat(), gl, cv: K.cv, off(all) { K.off(); Cells.later(); if (live === me) live = null; if (all) drop(); }}; return live = me;
}

/* ---------- 交接那一格：满屏的巷子，换页时当盖布。票夹停着时先画好 ---------- */
async function cover(o) {
  const tick = ticker(o), own = live && (!o.gl || live.gl === o.gl) ? null : await front(Object.assign({}, o, {page: o.page && {boxes: o.page.boxes}})), f = own || live, gl = f.gl, w = f.cv.width, h = f.cv.height, d = new Uint8Array(w * h * 4);
  /* 画完先在显卡里抄一份，过两帧再一条一条读，不站着等显卡 */
  const t = gl.createTexture(), fb = gl.createFramebuffer(); f.draw(HAND); gl.bindTexture(gl.TEXTURE_2D, t); for (const q of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, q, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.copyTexImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 0, 0, w, h, 0); f.draw(0); gl.flush(); await o.rest(); await o.rest();
  for (let y = 0; y < h; y += 160) { const n = Math.min(160, h - y); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.readPixels(0, y, w, n, gl.RGBA, gl.UNSIGNED_BYTE, d.subarray(y * w * 4, (y + n) * w * 4)); gl.bindFramebuffer(gl.FRAMEBUFFER, null); await o.rest(); }
  gl.deleteFramebuffer(fb); gl.deleteTexture(t); if (own) own.off();
  const cv = o.make(w, h), g = cv.getContext('2d'); for (let y = 0; y < h; y += 64) { const n = Math.min(64, h - y), im = g.createImageData(w, n); for (let j = 0; j < n; j++) im.data.set(d.subarray((h - 1 - y - j) * w * 4, (h - y - j) * w * 4), j * w * 4); for (let i = 3; i < im.data.length; i += 4) im.data[i] = 255; g.putImageData(im, 0, y); await tick(); } return cv;
}

/* ---------- 后半段：游戏页，从 HAND 那一格开始，落在掷骰那一屏。不知道票夹里有什么 ---------- */
async function back(o) {
  const tick = ticker(o), { M, mats } = await ready(o, tick), { F0, y0, at: walk } = path(o), W = o.w, HH = o.h, gl = o.gl, col = colors(o), K = await open(o, [...TOWN, 'con', 'pic', 'dye'], M, mats, tick), X = {q: o.q || 0, K, drift: 0, idle: 0, n: 0, t: -1, at: 0}; drop();
  const px4 = c => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; return new Uint8Array(d.buffer, d.byteOffset, d.byteLength); };
  let dice = null, near = null, far_ = null; if (o.die && o.die.img) { const c = o.make(1024, 512); c.getContext('2d').drawImage(o.die.img, 0, 0, 1024, 512); await tick(); dice = K.tex(1024, 512, px4(c), false, 1); near = o.die.near; far_ = o.die.far; await tick(); }
  /* 阿蓬：一格一格换。画下一格和传上去分在两帧里 */
  const peng = o.buddy && o.buddy.img, pc = peng && o.make(560, 560), cw = peng ? peng.width / 8 : 0, ch = cw * 508 / 480; let pk = -1, nx = -1, nd = null; const pet = peng && K.tex(560, 560, null);
  /* 发呆那 32 格：整张图一次传上去，换格在显卡里抄，不用画到二维画布上再读回来。照着掷骰屏那只画的时候还走下面的老路 */
  const flip = peng && await K.cells(o.buddy, 560);
  const cell = k => { const x = pc.getContext('2d'); if (o.buddy.cell) { o.buddy.cell(x, 560, k, null); return px4(pc); } x.clearRect(0, 0, 560, 560); x.drawImage(peng, k % 8 * cw, (k >> 3) * ch, cw, ch, 40, 26, 480, 508); return px4(pc); };
  const hz = 200 + (HH - 350) * .1, dF = 9.6 * F0 / (200 + (HH - 350) * .4 - hz), dD = 9.6 * F0 / (200 + (HH - 350) * .93 - hz), PU = 186 * clamp(HH / 844, .62, 1.05) * dF / F0, px = -W * dF / F0 * .1, rd = dF - 5, rx = W * rd / F0 * .25, ds = 1 - 3.65 * (.0708 - 1 / dD) /* 图是在 14 米那么近取的；矮屏上它站得远，看着扁一点 */, dz = -.7043 + 2.25 * (1 - ds), nw = {default: [1, 1], yellow: [.7, .6], red: [.7, .7], blue: [.4, .8], white: [.18, .2]}[o.pal] || [1, 1];
  let bn = [.0332, dz, 3.953, 4.3705 * ds], bf = [.0518, -.3565, 5.4132, 4.9331]; if (dice && o.die.cut) { bn = o.die.whole(0); bf = o.die.whole(1); near = o.die.cut(0, ...bn); far_ = o.die.cut(1, ...bf); }   // 横、底、宽、高。现烤的那张整块都用上，地上那圈光才不会被裁出直边
  /* 走过去：接着门口的速度，越走越快，最后稳稳停住。等骰子的时候从 HOLD 那一点接着往前飘，放行以后把剩下的路走完 */
  const TH = HOLD, YH = walk(TH), camAt = (t, dr) => !dr ? walk(t) : t <= TH ? walk(t) + dr * sm(HAND, TH, t) : (YH + dr) * walk(t - 260 * (1 - Math.exp((TH - t) / 260)) * (1 - sm(TH + 300, TT.rest - 100, t))) / YH; /* 重新迈步也是慢慢快起来 */
  X.q && K.size(QUAL[X.q].size);
  const draw = (t, now = 0) => {
    if (K.dead) return; if (t === X.t) X.n += clamp(now - X.at, 0, 50); X.t = t; X.at = now; const n = t + X.n; K.clear(); if (t >= TT.melt[1]) return; t = Math.max(t, HAND); let z;
    const y = camAt(t, X.drift), far = clamp(-y / DW, 0, 1), k = sm(HAND, TT.stride, t) /* 从门口那份光、雾、雨慢慢换成街里的 */, on = sm(HAND, HAND + 380, t) /* 街里的灯和灯下的阿蓬从雾里显出来 */, end = 1 - sm(.0, .26, far), cy = (HH / 2 - hz) * (1 - sm(0, .92, far)), bob = k * .016 * Math.sin(y * .42) * sm(.02, .2, far) * sm(1, .8, far), e = [0, y, EYE + bob], P = [2 * F0 / W, 2 * F0 / HH, 2 * cy / HH, 0], glow = mix(DOOR.glow, mix(.46, .0, end), k), siz = mix(.20, DOOR.siz, sm(.3, 1, far)), lam = sm(.03, .22, far) * on;
    town(K, M, {e, P, f: F0, G: [glow, siz, mix(DOOR.night, 1 - .3 * end, k), mix(-DW - y + DOOR.clear, 5, k)], N: end, t, n, q: X.q, col, y0, st: sm(0, .17, far), rain: mix(DOOR.rain, sm(.02, .20, far) * mix(.8, 1.5, sm(.5, 1, far)), k), slant: k * .75 * sm(.25, .85, far), fog: mix(DOOR.fog, .026, k),
      floor(z) { gl.uniform2f(z.p1, 0, -130 - dD); gl.uniform2f(z.p2, px, -130 - dF); gl.uniform3f(z.dc, 0, 0, 0); gl.uniform4f(z.uD1, 0, -130 - dD, Math.max(.001, 2.05 * on), .035 * on); gl.uniform4f(z.uD2, rx, -130 - rd, Math.max(.001, 2.747 * on), .81 * on); gl.uniform1f(z.neon, nw[0] * on); gl.uniform1f(z.wet, nw[1]); gl.uniform1f(z.pool, .22 * on); gl.uniform1f(z.uDa, 0); gl.uniform1f(z.uF0, F0); gl.uniform3f(z.ac, ...col.ac); gl.uniform3f(z.ac2, ...col.ac2); gl.uniform3f(z.ink, ...col.ink); gl.uniform3f(z.lit, ...col.lit); },
      /* 灯：杆在右边，手臂伸到阿蓬头顶，走到跟前自己就出了画面 */
      lamp(set) { if (lam < .01) return; const ly = dF * U + .4, lx = px * U + .3; let z = set('con'); gl.uniform4f(z.uO, lx, ly, 6.5, 0); gl.uniform2f(z.uR, .16, 2.3); gl.uniform3f(z.uC, .40 * lam, .34 * lam, .23 * lam); K.run('con'); z = set('glo'); gl.uniform4f(z.uO, lx, ly, 6.5, 0); gl.uniform2f(z.uR, 1.5, 1.2); gl.uniform3f(z.uC, .95 * lam, .80 * lam, .58 * lam); K.run('glo'); }});
    if (o.land && t > 3200) { o.land.draw(sm(3200, 4100, t), HH / 2 - cy, Date.now()); K.lost(); gl.enable(gl.DEPTH_TEST); }   /* 地换成掷骰那一屏的场景图 */
    /* 阿蓬和两颗骰子 */
    if (on > 0) {
      const ph0 = (t - LAND) * .012 + X.idle * (t < TH ? 1 : 1 - sm(TH, LAND - 60, t)) /* 掷骰那一屏的它从第 0 帧开始动，这边提前对好拍 */, k0 = (Math.floor(ph0) % 62 + 62) % 62, fold = q => q >= 32 ? 62 - q : q, k1 = fold(k0);
      const lv = peng && o.buddy.live && o.buddy.live(); if (lv) { const q = lv.name + lv.f; if (pk !== q) { K.put(pet, 560, 560, cell(k1)); pk = q; nx = -1; } } else if (flip) { if (pk !== k1) { flip(pet, k1); pk = k1; } } else if (peng) { if (pk !== k1) { K.put(pet, 560, 560, nx === k1 ? nd : cell(k1)); pk = k1; nx = -1; } else if (nx < 0) { nx = fold((k0 + 1) % 62); nd = cell(nx); } }
      const flat = (t_, r_, d_, z_, w2, hh, uv, m) => { z = K.set('pic'); gl.uniform4f(z.uO, r_ * U, d_ * U, z_ * U, m === 2 ? -1 : 1); gl.uniform2f(z.uR, w2 * U, hh * U); gl.uniform4f(z.uC, uv[0], uv[1], uv[2], uv[3]); gl.uniform4f(z.uM, m, .34 * nw[1], 1 - end, n / 1000 % 900); gl.uniform1f(z.uOn, on); gl.bindTexture(gl.TEXTURE_2D, t_); K.run('pic'); }, PH = 560 / 330 * PU, PW = PH, dn = -FT * PU; gl.disable(gl.DEPTH_TEST);
      if (peng) flat(pet, px, dF, dn, PW, PH, [0, 0, 1, 1], 2);
      if (peng) { flat(pet, px, dF, dn, PW, PH, [0, 0, 1, 1], 0); const c = [.498, .902, 1]; z = K.set('dye'); gl.uniform4f(z.uO, px * U, dF * U, dn * U, 1); gl.uniform2f(z.uR, PW * U, PH * U); gl.uniform3f(z.p1, 0, dD, 1.629); gl.uniform3f(z.p2, rx, rd, 2.183); gl.uniform3f(z.c1, ...c); gl.uniform3f(z.c2, ...c); gl.uniform3f(z.uKk, .15, 1.59, .26); gl.uniform1f(z.uOn, on); gl.bindTexture(gl.TEXTURE_2D, pet); gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); K.run('dye'); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); }
      if (dice) { flat(dice, rx + bf[0], rd, bf[1], bf[2], bf[3], far_, 0); flat(dice, bn[0], dD, bn[1], bn[2], bn[3], near, 0); } /* 骰子站在它前面：手伸过来是被挡住的 */ gl.enable(gl.DEPTH_TEST);
    }
    /* 镜头停稳以后 150 毫秒里整层透开，露出底下掷骰那一屏 */
    const o_ = 1 - sm(TT.melt[0], TT.melt[1], t); if (o_ < 1) { gl.disable(gl.DEPTH_TEST); gl.blendColor(0, 0, 0, o_); gl.blendFunc(gl.ZERO, gl.CONSTANT_ALPHA); K.set('sky'); K.run('sky'); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.enable(gl.DEPTH_TEST); }
  };
  /* 等骰子：每秒飘一米多，先收住脚再匀着飘，到第 8 秒停下 */
  const float = ms => { const s = Math.min(ms, 8000) / 1000; return 7 * (1 - Math.exp(-s / .28)) + 1.5 * s - s * s * 1.5 / 16; };
  draw(TT.stride); await tick(); draw(HAND); X.t = -1; /* 备的时候画的不算停着，雨从交接那一格接着下 */
  return {draw, wait(ms) { X.drift = float(ms); X.idle = (ms * .012 + 31) % 62 - 31; X.n = ms; X.t = -1; draw(TH); }, grade: grader(X), get q() { return X.q; }, get stat() { return K.stat; }, slice: tick.stat(), off() { K.off(); }};
}

/* 盖布揭开 ms 毫秒以后该画第几毫秒：从停着的那一格慢慢迈步，约半秒回到原来的速度，不窜 */
const after = ms => HAND + Math.max(0, ms) - 260 * (1 - Math.exp(-Math.max(0, ms) / 260));
module.exports = { AA: true, MS, HAND, STAY: 2100 /* 故事页还没到，前半停在这儿：门开了，巷子里下着雨 */, HOLD, LAND, SHOW: TT.melt[0], GRADES: QUAL.length - 1, front, cover, back, after, drop, ready, QUAL };
