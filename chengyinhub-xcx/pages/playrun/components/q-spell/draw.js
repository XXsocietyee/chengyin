'use strict';
// 选字的画面和一举一动，照原型 kinds/spell/kind.js。不碰 wx：真机的 index.js 和截图的 demo.js 都用它。
// Play({ canvas, webgl, data, area, look, pal, reduced, clock, out })
//   keep 上一回的 snapshot()：转屏、版面变了重开时接着来
//   out.set(patch) 普通界面要变的几项（字块、手指、拖着的字、缺口按钮）；out.fire(name, detail) 发事件
const { mix, clamp, smooth, fb } = require('../q-kit/u.js');
const { stage } = require('../q-kit/stage.js');
const { shot } = require('../q-kit/shot.js');
const { colors } = require('../q-kit/colors.js');
const { Mat, glyph, stub, tube, blur } = require('./mat.js');
const { Model, tray, board, FIXED } = require('./model.js');
const S = require('./style.js');
const K9 = require('./type.js'); // 键盘来字

const D = 2;
const FACE = 'CyMaShan,STKaiti,"Kaiti SC",KaiTi,serif';
const SHIFT = [[-0.1, 0.1], [0.1, 0.1], [0.08, -0.08], [-0.08, -0.1], [0, 0.12], [0.12, 0], [-0.12, 0], [0, -0.1]];
const PAD = { survival: 7, cyber: 24, paper: 5, stardust: 8 };

function Play(o) {
  const { clock, out, reduced } = o;
  const C = colors(o.look, o.pal), mat = C.mat, cy = mat === 'cyber';
  const m0 = Model(o.keep ? Object.assign({}, o.data, { done: { picks: o.keep.picks }, text: o.keep.text }) : o.data);
  const now = clock.now;
  // said 这一份已经交过或说过错；wait 在等回执，dim 等久了；won 开始收尾的时刻
  const G = { t: now(), idle: now(), said: false, wait: 0, won: 0, down: false, demo: null, hurt: 0, phase: 'play', ended: false, off: false, dead: false, dim: false, gl: {} };
  const K = o.keep || null;
  // 原型的字块离底边 40，外壳给到 38
  const area = Object.assign({}, o.area, { bottom: o.area.bottom - 2 });
  const ty = m0.typed || '', long = ty === 'text'; // 字从键盘来；long 是不知道几个字的
  let seen = K ? K.seen : null, L, B, m, st, id, T = null;

  // ---------- 摆匾 ----------
  const shape = (ch) => {
    if (G.gl[ch]) return G.gl[ch];
    return (G.gl[ch] = pipe(glyph(ch, B.cw, B.ch, cy ? 1.06 : 0, FACE)));
  };
  const pipe = (k) => (cy ? tube(k, B.cw, B.ch, thick(B.cw)) : k);
  const thick = (w) => Math.max(Math.min(5, w * 0.05), Math.min(8.5, w * 0.03));
  // 灯牌上的缺口本身看不见，没有残笔就是一块空牌子：空位上弯一圈没亮的管子，放了字就没了
  const ring = (v, x, y) => long ? T.ring(v.x + x, v.y + y) : Math.max(0, 1 - Math.abs(oval(v, x, y) - 0.94) * 0.384 * Math.min(B.cw, B.ch) / Math.max(4, B.cw * 0.018));
  // 缺口外面露着的那几笔
  const rest = (v) => v.left || (v.left = pipe(stub(v.stub, B.cw, B.ch, cy ? 1.06 : 0, cy ? (x, y) => oval(v, x, y) < 1 : null)));
  const oval = (v, x, y) => { const dx = x / B.cw - 0.5 - v.o[0], dy = y / B.ch - 0.5 - v.o[1]; return Math.sqrt(dx * dx / 0.152 + dy * dy / 0.14); };
  // 缺口的边：一个毛边的椭圆，0 在边上，负数在里面
  // 残笔只画到椭圆的 0.94，毛边不能缩得比它还小，不然笔画和缺口之间露出一条白
  const dist = (v, x, y) => { if (long) return T.dist(x, y); const e = oval(v, x - v.x, y - v.y), z = e + (fb(x * 1.1 + v.i * 97, y * 1.1) - 0.5) * 0.62; return v.stub ? Math.min(z, e / 0.95) : z; };
  const inGap = (list) => (x, y) => { const q = y < B.RH && id[(y | 0) * B.RW + (x | 0)]; return !!q && (!list || list.indexOf(m0.vs[q - 1]) >= 0); };
  const tubeIn = (list) => (c, hw) => { const t = inGap(list); return c.px.some((p) => t((p % hw) * 2, (p / hw | 0) * 2)); };
  const near = (x, y) => { const t = inGap(m0.vs.filter((v) => !m0.char(v))); for (let a = -4; a < 5; a += 4) for (let c = -4; c < 5; c += 4) if (t(x + c, y + a)) return true; return false; };

  function lines() {
    const z = st.make2d(B.RW, B.RH), { RW, RH, px, py, pw, ph, cw, sheet } = B;
    if (!z) return;
    const c = z.ctx;
    c.strokeStyle = '#fff'; /* ds-ok 只当遮罩用 */
    if (mat === 'survival' || cy) {
      c.lineWidth = 1.5 * D;
      const rh = (cy ? 30 : 58) * D, bw = (cy ? 84 : 128) * D, o3 = 3 * D;
      c.beginPath();
      for (let y = (py % rh) - rh, k = 0; y < RH; y += rh, k++) { c.moveTo(0, y); c.lineTo(RW, y); for (let X = (k % 2 ? 0.3 : -0.2) * bw; X < RW; X += bw) { c.moveTo(X, y); c.lineTo(X, y + rh); } }
      c.stroke();
      c.clearRect(px - o3, py - o3, pw + o3 * 2, ph + o3 * 2); // 原型用反向剪裁空出匾，小程序没有，画完擦掉一样
    }
    if (mat === 'survival') { c.lineWidth = 3.4 * D; c.strokeRect(px, py, pw, ph); c.lineWidth = 1.1 * D; c.strokeRect(px + 6 * D, py + 6 * D, pw - 12 * D, ph - 12 * D); }
    if (mat === 'paper') { c.lineWidth = D; c.beginPath(); for (let X = px + 18 * D - cw * 4; X < RW; X += cw / (cw > 200 ? 3 : 2)) if (X > sheet[0] + 14 * D && X < sheet[0] + sheet[2] - 14 * D) { c.moveTo(X, sheet[1] + 22 * D); c.lineTo(X, sheet[1] + sheet[3] - 22 * D); } c.stroke(); }
    const d = c.getImageData(0, 0, RW, RH).data;
    for (let i = 0; i < m.l.length; i++) m.l[i] = d[i * 4 + 3] / 255;
    z.canvas.width = z.canvas.height = 1;
  }

  function build() {
    L = tray(ty ? 8 : m0.tiles.length, area);
    B = ty ? K9.board((y1) => board(long ? ['', '', ''] : m0.slots.map((s) => s.ch), area, y1, mat, D), area, L.y - 12) : board(m0.slots.map((s) => s.ch), area, L.y - 12, mat, D);
    st = stage(o.canvas, { w: B.W, h: B.H, dpr: D, type: o.webgl ? 'webgl' : '2d', attrs: { preserveDrawingBuffer: true } });
    if (o.webgl && !st.gl) return false;
    id = new Uint8Array(B.RW * B.RH);
    m = Mat(st, { C, w: B.RW, h: B.RH, board: B.board, sheet: B.sheet, now, bad: (c, hw) => c.px.some((p) => near((p % hw) * 2, (p / hw | 0) * 2)) });
    lines();
    if (long) T = K9.Text({ B, D, st, font: FACE, pipe: (a, w, h, z) => (cy && z > 60 ? tube(a, w, h, thick(z)) : a) });
    m0.slots.forEach((s, i) => {
      const k = i % B.co, cx = B.px + 18 * D + (m0.rtl ? B.co - 1 - k : k) * B.cw, cyy = B.py + 13 * D + (i / B.co | 0) * B.ch;
      if (FIXED.indexOf(s.kind) >= 0) { stamp(shape(s.ch), cx, cyy, 0); return; }
      const v = m0.vs.find((q) => q.slot === i);
      v.x = cx; v.y = cyy; v.o = v.stub ? v.stub.o : SHIFT[(i * 3) % 8].map((k, j) => k * (j ? 0.6 : 0.2)); // 偏向跟残笔一起来；老题没有，按格号挑，横着少偏，不然切到格子边是一刀直线
      if (long) T.lay(v, m0.char(v), false);
      hole(v);
    });
    m0.vs.forEach((v) => { v.off = !!K && K.bad.indexOf(v.i) >= 0; ink(v); });
    // 手指示范时从笔画最多的那一行抹过去
    let top = 0;
    B.dy = B.py + Math.round(B.ph * 0.36);
    for (let y = B.py + 24 * D; y < B.py + B.ph - 24 * D; y += 6) { let su = 0; for (let k = -16; k <= 16; k += 8) for (let X = B.px + (B.pw * 0.2 | 0); X < B.px + B.pw * 0.84; X += 3) su += m.g[(y + k) * B.RW + X]; if (su > top) { top = su; B.dy = y; } }
    bloom();
    m.sync();
    const known = m0.vs.filter((v) => m0.char(v));
    // 重开：只把摸过的那几格摆回来，没摸过的还要玩家自己摸；交过、说过错的不会再交一次
    const wet = K ? known.filter((v) => K.wet.indexOf(v.i) >= 0) : known;
    if (wet.length) m.soak(round(wet));
    if (K) { G.said = K.said; G.off = K.off; G.wait = K.wait ? now() : 0; }
    m.I = reduced || K ? 1 : 0;
    return true;
  }
  function hole(v) {
    for (let y = 0; y < B.ch; y++) for (let X = 0; X < B.cw; X++) { const q = (v.y + y) * B.RW + v.x + X, z = (dist(v, v.x + X, v.y + y) - 1) * 0.384 * Math.min(B.cw, B.ch); m.v[q] = z; id[q] = z < 0 ? v.no : 0; }
  }
  const cell = (list) => (x, y) => list.some((v) => x >= v.x && x < v.x + B.cw && y >= v.y && y < v.y + B.ch);
  // 缺口连同外面一圈，毛边，不露出方框
  const round = (list) => (x, y) => list.some((v) => cell([v])(x, y) && dist(v, x, y) < 1.6);
  const tubeAt = (list) => { const t = cell(list); return (c, hw) => t((c.px[0] % hw) * 2, (c.px[0] / hw | 0) * 2); };
  function stamp(a, x0, y0, no) {
    const dx = Math.round(B.cw * 0.16), dy = Math.round(B.ch * -0.14);
    for (let y = 0; y < B.ch; y++) for (let x = 0; x < B.cw; x++) { const i = (y0 + y) * B.RW + x0 + x, on = no && id[i] === no, X = on ? x - dx : x, Y = on ? y - dy : y; m.g[i] = X >= 0 && X < B.cw && Y >= 0 && Y < B.ch ? a[Y * B.cw + X] : 0; }
  }
  // 有残笔：外面一直是残笔，里面是放的字，接不接得上自己看得出，和网页一样；全对以后（sure）换成整个字。
  // 没有残笔的老题：里外一起换字，判错的那格（off）里面那一块错开，一直留到换字
  function ink(v) {
    const ch = m0.char(v);
    if (long) { inkLong(v, ch); return; }
    const a = ch ? shape(ch) : null;
    if (v.stub && !v.sure) {
      const s = rest(v);
      for (let y = 0; y < B.ch; y++) for (let x = 0; x < B.cw; x++) { const i = (v.y + y) * B.RW + v.x + x, q = y * B.cw + x; m.g[i] = id[i] !== v.no ? s[q] : a ? a[q] : 0; m.f[i] = a ? 1 : 0; }
      return;
    }
    if (a) stamp(a, v.x, v.y, v.off ? v.no : 0);
    for (let y = 0; y < B.ch; y++) for (let x = 0; x < B.cw; x++) { const i = (v.y + y) * B.RW + v.x + x; if (!a) m.g[i] = cy ? ring(v, x, y) : 0; m.f[i] = a ? 1 : 0; }
  }
  function inkLong(v, ch) {
    const a = ch ? T.ink(v, v.off) : null;
    for (let y = 0; y < B.ch; y++) for (let x = 0; x < B.cw; x++) { const i = (v.y + y) * B.RW + v.x + x; m.g[i] = a ? a[y * B.cw + x] : cy ? ring(v, x, y) : 0; m.f[i] = a && !(T.last(v.y + y) && T.bare(v.x + x, v.y + y)) ? 1 : 0; }
  }
  // 字变长了：空跟着重排。匾不动
  function relay() {
    const v = m0.vs[0];
    m.wipe(inGap([v]));
    for (let y = 0; y < B.ch; y++) { const i = (v.y + y) * B.RW + v.x; m.g.fill(0, i, i + B.cw); m.f.fill(0, i, i + B.cw); m.v.fill(99, i, i + B.cw); id.fill(0, i, i + B.cw); }
    T.lay(v, m0.char(v), G.typing);
    hole(v);
    if (G.said && m0.full()) { ink(v); bloom(); m.sync(); m.soak(round([v])); clock.kick(loop); } else fill([v]); // 没改过字，还是摸过的样子
  }
  // 星尘：字周围一圈光晕
  function bloom() {
    if (mat !== 'stardust') return;
    const w = B.RW >> 2, h = B.RH >> 2, q = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) q[y * w + x] = m.g[y * 4 * B.RW + x * 4 + 1];
    blur(q, w, h, 4, 3);
    for (let y = 0; y < B.RH; y++) {
      const v = Math.min(h - 1.01, y / 4), j = v | 0, t = v - j;
      for (let x = 0; x < B.RW; x++) { const u = Math.min(w - 1.01, x / 4), i = u | 0, s = u - i, k = j * w + i; m.l[y * B.RW + x] = (q[k] * (1 - s) + q[k + 1] * s) * (1 - t) + (q[k + w] * (1 - s) + q[k + w + 1] * s) * t; }
    }
  }
  function fill(vs) {
    vs.forEach((v) => { v.off = false; ink(v); });
    bloom();
    dry(vs);
    m.sync();
    clock.kick(loop);
  }
  function dry(vs) { m.wipe(inGap(vs)); if (ty) m.damp((long ? inGap : round)(vs.filter((v) => m0.char(v))), K9.DAMP[mat]); }

  // ---------- 手 ----------
  const free = () => !G.dead && !G.won && !G.wait && G.phase !== 'judging' && G.phase !== 'right';
  const covered = (v) => m.cover(inGap([v]), 2) > (ty ? K9.RUBBED(mat) : 0.55);
  const ready = () => m0.full() && m0.vs.every(covered);
  const at = (x, y) => m0.vs.find((v) => x >= v.x && x < v.x + B.cw && y >= v.y && y < v.y + B.ch);
  const mine = (x, y) => [(x - B.x) * D, (y - B.y) * D]; // 组件里的 px → 图像素
  const touched = () => { stopDemo(); m.I = 1; G.idle = now(); };

  function put(b, v) {
    if (!free()) return;
    const r = m0.put(b, v);
    G.said = false;
    fill(r.from ? [r.v, r.from] : [r.v]);
    out.fire('feel', { name: 'snap' });
    G.idle = now();
    told(`${b.t}，放进第 ${m0.vs.indexOf(r.v) + 1} 个空`);
  }
  function take(v) {
    if (!free() || !v.tile) return;
    const t = v.tile.t;
    m0.take(v);
    m0.last = v;
    G.said = false;
    fill([v]);
    if (m0.char(v)) m.soak(round([v])); // 露出服务器揭开的字，本来就看得见
    told(`${t}，拿回来了`);
  }
  function told(t) {
    paint();
    const n = m0.filled(), all = m0.vs.length;
    out.set({ said: n < all ? `${t}，还差 ${all - n} 个` : `${t}，点一下匾` });
    out.fire('step', { n, total: all });
  }
  // 摸不动的人：点一下匾，没摸过的缺口全算摸过
  function scrub() {
    m0.vs.filter((v) => !covered(v)).forEach((v) => {
      if (cy) { m.co.forEach((c) => { const p = c.px[0]; if (c.t0 < 0 && tubeIn([v])(c, B.RW >> 1)) m.touch((p % (B.RW >> 1)) * 2, (p / (B.RW >> 1) | 0) * 2, true); }); return; }
      for (let k = 0; k < 6 && !covered(v); k++) for (let y = 0.08; y < 1; y += 0.1) m.line(v.x, v.y + B.ch * y, v.x + B.cw, v.y + B.ch * (y + 0.05), true);
      m.soak(inGap([v]));
    });
    G.said = false;
    G.idle = now();
    paint();
    clock.kick(loop);
  }
  function judge(t) {
    if (G.said || !free() || G.down || G.typing || t - G.idle < 0.3 || !ready() || (cy && t - G.idle < 0.8)) return;
    G.said = true;
    G.wait = t;
    G.dim = false;
    paint();
    out.fire('answer', { answer: ty ? m0.answer() : { picks: m0.picks() } });
  }

  let hand = null, tile = null;
  const board_ = {
    down(x, y) {
      if (!free()) return;
      touched();
      const p = mine(x, y);
      hand = { x: p[0], y: p[1], mv: 0, shut: G.typing || now() - G.shut < 0.4 }; // 键盘开着时点一下是收键盘，不是再打开
      G.down = true;
      if (mat === 'stardust') m.touch(p[0], p[1], 1);
      out.fire('busy', { on: true });
      clock.kick(loop);
    },
    move(x, y) {
      if (!hand) return;
      const p = mine(x, y), d = Math.hypot(p[0] - hand.x, p[1] - hand.y);
      if (d < 3 * D) return;
      hand.mv += d / D;
      if (hand.mv > 7) {
        m.line(hand.x, hand.y, p[0], p[1]);
        const v = at(p[0], p[1]);
        if (v) m0.last = v;
        if (G.off) { G.off = false; G.said = false; }
      }
      hand.x = p[0]; hand.y = p[1];
      G.idle = now();
      clock.kick(loop);
    },
    up() {
      if (!hand) return;
      const h = hand;
      board_.cancel();
      if (h.mv >= 7) return;
      const v = at(h.x, h.y);
      if (v) m0.last = v;
      if (ty && (v || !m0.full())) { if (!h.shut) ask(v || m0.blank()); return; } // 点字：接着打；点匾上别处：算摸过
      if (m0.full() && !ready()) scrub();
      else if (v && v.tile && id[(h.y | 0) * B.RW + (h.x | 0)] === v.no) take(v);
    },
    // 来电、下拉打断：松开手，已经摸出来的留着
    cancel() {
      if (!hand) return;
      hand = null;
      G.down = false;
      G.idle = now();
      out.fire('busy', { on: false });
      paint();
      clock.kick(loop);
    },
  };
  const tiles = {
    down(k, x, y) {
      const b = m0.tiles[k];
      if (!b || !free()) return;
      touched();
      tile = { b, k, x, y, on: false };
      paint();
    },
    move(x, y) {
      if (!tile || tile.b.v) return;
      const dx = x - tile.x, dy = y - tile.y;
      if (!tile.on && Math.hypot(dx, dy) > 6) { tile.on = true; out.fire('feel', { name: 'touch' }); out.fire('busy', { on: true }); paint(); }
      if (tile.on) ghost(tile.k, dx, dy - 26, 1.12);
    },
    up(x, y) {
      if (!tile) return;
      const q = tile;
      tiles.cancel();
      if (!q.on) { tiles.tap(q.k); return; }
      const v = at(...mine(x, y - 26)) || at(...mine(x, y));
      if (v) put(q.b, v);
    },
    cancel() {
      if (!tile) return;
      const on = tile.on;
      tile = null;
      G.idle = now();
      if (on) { ghost(-1); out.fire('busy', { on: false }); }
      paint();
      clock.kick(loop);
    },
    tap(k) {
      const b = m0.tiles[k];
      if (!b || !free()) return;
      touched();
      if (b.v) take(b.v); else put(b);
    },
  };
  // 读屏点缺口：放满了就算摸过，摸过的再点拿回来，空的就选中它
  function tapGap(k) {
    const v = m0.vs[k];
    if (ty && k < 0 && free()) { touched(); if (m0.full() && !ready()) scrub(); return; }
    if (!v || !free()) return;
    touched();
    m0.last = v;
    if (ty) { ask(v); return; }
    if (m0.full() && !ready()) scrub(); else if (v.tile) take(v); else out.set({ said: `第 ${k + 1} 个空` });
  }

  // ---------- 键盘 ----------
  const ask = (v) => { if (out.keys) out.keys(m0.vs.indexOf(v)); };
  function type(text) {
    if (!free()) return;
    touched();
    const n = m0.filled() + m0.text.length, ch = m0.type(text);
    if (ch.length) { G.said = false; ch.forEach((v) => { v.off = false; }); if (long) G.lay = true; else fill(ch); }
    if (m0.filled() + m0.text.length > n) out.fire('feel', { name: 'snap' });
    clock.kick(loop);
  }
  // 键盘开、关。关了才算打完：输入法还没选定的字不会被当成答案
  function keys(on) {
    if (G.typing === on) return;
    if (on) stopDemo();
    G.typing = on;
    G.idle = now();
    if (long) G.lay = true;
    if (on) { clock.kick(loop); return; }
    G.shut = now();
    m0.trim();
    told(m0.full() ? '写好了' : '还没写完');
    if (m0.full() && !ready()) G.demo = { t: now() + 0.35, kind: 'rub', v: m0.vs.find((v) => !covered(v)), p: null };
    clock.kick(loop);
  }

  // ---------- 普通界面 ----------
  let shown = '';
  function paint() {
    const wait = !!G.wait;
    const p = {
      tray: S.tray(L, G.won ? 'won' : wait && G.dim ? 'wait' : ''),
      tiles: m0.tiles.map((b, k) => { const q = L.at(k), off = !!b.v || (tile && tile.on && tile.b === b); return { k, t: b.t, style: S.tile(C, m, L.size) + S.place(q.x - L.x, q.y - L.y) + (off ? 'opacity:.13;' : '') + (tile && tile.b === b ? 'transform:scale(.95);' : ''), label: b.v ? `${b.t}，已放上，点一下拿回来` : `${b.t}，点一下放进空里` }; }),
      gaps: m0.vs.map((v, k) => ({ k, style: S.gap(B, v, D), label: `第 ${k + 1} 个空${m0.char(v) ? `，${m0.char(v)}` : ''}` })),
      locked: wait || !!G.won,
    };
    if (ty) Object.assign(p, S.typed(B, D, m0, long));
    const key = JSON.stringify(p);
    if (key !== shown) { shown = key; out.set(p); }
  }
  const pad = (x, y, on) => out.set({ pad: S.pad(mat, C, B.x + x, B.y + y, on) });
  const ghost = (k, dx, dy, z, a) => out.set(k < 0 ? { ghost: null } : { ghost: { t: m0.tiles[k].t, style: S.tile(C, m, L.size) + S.lift(mat) + S.place(L.at(k).x, L.at(k).y) + `transform:translate(${dx.toFixed(1)}px,${dy.toFixed(1)}px) scale(${z});opacity:${a == null ? 1 : a};` } });

  // ---------- 示范 ----------
  function demo() {
    if (!free() || G.down || G.typing || tile || (G.demo && !(G.demo.sweep && now() < G.demo.t))) return;
    const kind = m0.full() ? 'rub' : 'put';
    if (kind === 'rub' && ready()) return;
    G.demo = { t: Math.max(now(), G.t + 0.75), kind, v: m0.vs.find((v) => !m0.char(v) || (kind === 'rub' && !covered(v))), k: m0.tiles.findIndex((b) => !b.v), p: null };
    clock.kick(loop);
  }
  function stopDemo() { if (!G.demo) return; G.demo = null; pad(0, 0, false); ghost(-1); }
  function runDemo(t) {
    const d = G.demo;
    let u = t - d.t;
    if (u < 0) return;
    if (reduced) { // 不动的样子：手指停在该去的地方
      const v = d.v;
      if (!d.p) { d.p = 1; pad((v.x + B.cw / 2) / D, (v.y + B.ch / 2) / D, true); if (d.kind === 'put' && d.k >= 0) ghost(d.k, 0, -10, 1.12); }
      if (u > 1.6) stopDemo();
      return;
    }
    if (d.sweep) {
      const k = clamp(u / 1.15), e = k * k * (3 - 2 * k), X = B.board[0] + B.board[2] * mix(0.24, 0.8, e), y = B.dy + Math.sin(e * 13) * 12 * D;
      if (d.p) { m.line(d.p[0], d.p[1], X, y, !d.p2); d.p2 = 1; }
      d.p = [X, y];
      pad(X / D, y / D, k < 0.97);
      if (k >= 1) stopDemo();
      return;
    }
    if (d.kind === 'rub') {
      const k = clamp(u / 1.15), e = k * k * (3 - 2 * k);
      pad((d.v.x + B.cw * (0.5 + 0.34 * Math.sin(e * 15))) / D, (d.v.y + B.ch * mix(0.14, 0.86, e)) / D, k < 0.97);
      if (k >= 1) stopDemo();
      return;
    }
    if (ty) { // 手指走到空上，按一下
      const k = clamp(u / 1.2), e = smooth(0, 0.5, k), x = d.v.x + B.cw / 2, y = d.v.y + B.ch / 2, press = Math.sin(clamp((k - 0.5) / 0.3) * Math.PI);
      pad((x + (1 - e) * 70 * D) / D, (y + (1 - e) * 90 * D) / D + press * 5, k < 0.9);
      if (k >= 1) stopDemo();
      return;
    }
    if (d.k < 0) { stopDemo(); return; }
    // 字块自己往缺口飞一趟，到边上淡掉，不落进去
    const q = L.at(d.k), dx = B.x + (d.v.x + B.cw / 2) / D - q.x - L.size / 2, dy = B.y + (d.v.y + B.ch / 2) / D - q.y - L.size / 2;
    const k = clamp(u / 1.1), e = k * k * (3 - 2 * k);
    ghost(d.k, dx * e, dy * e - Math.sin(e * Math.PI) * 14, (1 + 0.12 * Math.min(1, e * 6)).toFixed(2), clamp((1 - k) / 0.22).toFixed(2));
    if (k >= 1) stopDemo();
  }

  // ---------- 每一帧 ----------
  function loop(dt, t) {
    if (G.dead) return false;
    let on = false;
    if (m.I < 1 && !G.wait) { m.I = reduced ? 1 : Math.max(m.I, smooth(0, 0.55, t - G.t)); m.dirty = true; on = true; }
    if (G.lay) { G.lay = false; relay(); }
    if (G.demo) { runDemo(t); on = true; }
    // 在等：头 0.4 秒和网页一样不动，再久就整块轻轻浮着，回执来了落回去
    if (G.wait) {
      const u = t - G.wait - 0.4;
      if (u > 0 && !G.dim) { G.dim = true; paint(); }
      if (u > 0 && !reduced) { m.I = 1 - 0.05 * (1 - Math.cos(u * 3.2)); m.dirty = true; }
      on = true;
    }
    if (G.hurt) { on = true; if (t - G.hurt >= (cy ? 1.1 : 0.7)) { G.hurt = 0; out.fire('settle', { seq: seen.seq }); } }
    if (G.won) {
      m.W = clamp((t - G.won - 0.2) / 1.5);
      m.dirty = true;
      if (t - G.won > 2.1) { m.W = 1; m.step(dt, t); m.draw(t); end(); return false; }
      on = true;
    }
    const a = m.step(dt, t);
    if (a) m.draw(t);
    judge(t);
    return on || a || (!G.said && m0.full() && t - G.idle < 1.2);
  }

  // ---------- 对和错 ----------
  function wrong(ids) {
    const bad = ids ? m0.vs.filter((v) => ids.indexOf(String(v.i)) >= 0) : m0.vs;
    out.fire('feel', { name: 'wrong' });
    // 匾不动、灯也不灭：错的那格笔画接不上。有残笔的本来就接不上，老题把里面那块错开
    const old = (bad.length ? bad : m0.vs).filter((v) => !v.stub);
    if (old.length) { old.forEach((v) => { v.off = true; ink(v); }); bloom(); m.sync(); if (cy) m.soak(round(old)); }
    G.hurt = now();
    out.set({ said: '不对，换一个字' });
    clock.kick(loop);
  }
  function right() {
    G.hurt = 0;
    join();
    stopDemo();
    board_.cancel(); tiles.cancel();
    G.wait = 0;
    m.I = 1;
    G.won = now();
    G.said = true;
    out.fire('feel', { name: 'right' });
    out.set({ said: '对了' });
    if (cy) m.strikeAll(m.C[0], m.C[1]);
    paint();
    clock.kick(loop);
  }
  const join = () => { const L2 = m0.vs.filter((v) => v.off || v.stub); L2.forEach((v) => { v.off = false; v.sure = true; ink(v); }); if (L2.length) { bloom(); m.sync(); } };
  function offline() {
    G.wait = 0;
    m.I = 1;
    G.off = true;
    // 字都还在，只是要交的那几格淡回去：再摸一遍就是再交一次
    if (cy) m.dark(tubeAt(m0.vs)); else dry(m0.vs);
    out.set({ said: '没交上，点一下匾再交' });
    paint();
    clock.kick(loop);
  }
  function end() {
    if (G.ended) return;
    G.ended = true;
    const s = mat === 'survival' || cy ? B.board : B.sheet, p = PAD[mat] * D;
    const x = Math.max(0, s[0] - p), y = Math.max(0, s[1] - p), w = Math.min(B.RW, s[0] + s[2] + p) - x, h = Math.min(B.RH, s[1] + s[3] + p) - y;
    const at2 = { x: B.x + x / D, y: B.y + y / D, w: w / D, h: h / D }, seq = seen ? seen.seq : 0;
    shot(st, { x: x / D, y: y / D, w: w / D, h: h / D }).then((image) => { if (!G.dead) out.fire('settle', { seq, image: image || '', at: at2 }); });
  }

  const me = {
    ok: build(),
    demo,
    board: board_,
    tiles,
    tapGap,
    type,
    keys,
    model: m0,
    state: () => ({ B, L, m, G }),
    /** 外壳给的 phase 和 receipt。seq 涨了演一次，fail 涨了是没交上 */
    apply(phase, r) {
      if (G.dead) return;
      const rc = r || { seq: 0, fail: 0 }, first = !seen, old = seen || rc;
      seen = { seq: rc.seq, fail: rc.fail, all: !!rc.all };
      G.phase = phase || 'play';
      if (rc.all) { if (first || (old.all && !G.won)) me.skip(); else if (!G.won) right(); return; }
      if (first) return;
      if (rc.seq > old.seq && !rc.ok) { G.wait = 0; m.I = 1; paint(); wrong(rc.wrong); return; }
      if (rc.fail > old.fail || (phase === 'off' && G.wait)) { offline(); return; }
      if (rc.seq > old.seq) { G.wait = 0; m.I = 1; paint(); clock.kick(loop); }
    },
    /** 题面数据变了（提示拿走字、服务器揭开字）；换了题回 false，外面重开 */
    sync(data) {
      if (!m0.same(data)) return false;
      if (long && data.text && data.text !== m0.text) { m0.type(data.text); G.said = true; G.lay = true; if (G.won || (seen && seen.all)) relay(); }
      const n = m0.tiles.length;
      stopDemo(); tiles.cancel();
      const ch = m0.sync(data);
      if (m0.tiles.length !== n) L = tray(m0.tiles.length, area);
      if (ch.length) { if (!G.wait) G.said = false; fill(ch); const srv = ch.filter((v) => !v.tile && m0.char(v)); if (srv.length) m.soak(round(srv)); }
      paint();
      if (ch.length) out.fire('step', { n: m0.filled(), total: m0.vs.length });
      return true;
    },
    snapshot: () => ({ picks: m0.picks(), text: m0.text, wet: m0.vs.filter((v) => m0.char(v) && covered(v)).map((v) => v.i), said: G.said, bad: m0.vs.filter((v) => v.off).map((v) => v.i), off: G.off, wait: !!G.wait, seen, hurt: !!G.hurt }),
    /** 演完的样子 */
    skip() {
      if (G.ended || !(seen && seen.all)) return;
      join(); stopDemo();
      G.wait = 0;
      if (!G.won) { G.won = now(); if (cy) m.strikeAll(m.C[0], m.C[1]); }
      m.I = 1; m.W = 1;
      m.R.fill(1);
      m.co.forEach((c) => { c.arr = null; c.bad = false; c.die = -1; c.t0 = Math.max(0, now() - 9); });
      m.step(0.001, now()); m.draw(now());
      paint();
      end();
    },
    free() { if (G.dead) return; G.dead = true; clock.stop(); if (m) m.free(); st.free(); id = null; G.gl = {}; },
  };
  if (me.ok) { paint(); out.fire('step', { n: m0.filled(), total: m0.vs.length }); if (K && K.hurt) G.hurt = now(); if (!K && !reduced && m0.blank()) G.demo = { t: G.t + 0.75, sweep: true, p: null }; clock.kick(loop); }
  return me;
}

module.exports = { Play };
