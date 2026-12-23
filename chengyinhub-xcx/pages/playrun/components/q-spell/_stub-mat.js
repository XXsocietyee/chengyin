'use strict';
// 替身：components/q-kit/mat.js 到位后换掉（连同 _stub-glsl.js）。照搬原型 kit/mat.js，改的只有四处：
//   1. 画布和贴图走 q-kit/stage.js、gl.js；2. 字形大小用像素量，不信 measureText；
//   3. 没有 webgl 时用 flat() 在二维画布上画一个简单的；4. 多了 hurt（答错整块坏一下）、soak（直接算摸过）。
// 尺寸都是 2 倍图像素。g 字、l 线、v 缺口距离（负 = 里面）、f 缺口补上没有，改完调 sync()。
const { mix, hex, mixHex, noise, fb, wn } = require('../q-kit/u.js');
const { program, quad, tex, uniforms } = require('../q-kit/gl.js');
const { VS, fs } = require('./_stub-glsl.js');

const UZ = 64;
const REACH = { survival: 33, paper: 24, stardust: 50, cyber: 17 };

function blur(a, w, h, r, t) {
  const b = new Float32Array(a.length);
  const k = 2 * r + 1;
  for (let y = 0; y < h; y++) {
    let s = 0;
    for (let x = -r; x <= r; x++) s += a[y * w + Math.min(w - 1, Math.max(0, x))];
    for (let x = 0; x < w; x++) {
      b[y * w + x] = s / k;
      s += a[y * w + Math.min(w - 1, x + r + 1)] - a[y * w + Math.max(0, x - r)];
    }
  }
  for (let x = 0; x < w; x++) {
    let s = 0;
    for (let y = -r; y <= r; y++) s += b[Math.min(h - 1, Math.max(0, y)) * w + x];
    for (let y = 0; y < h; y++) {
      a[y * w + x] = s / k;
      s += b[Math.min(h - 1, y + r + 1) * w + x] - b[Math.max(0, y - r) * w + x];
    }
  }
  return t > 1 ? blur(a, w, h, r, t - 1) : a;
}

// 把笔画收成一根中线
function skeleton(a, w, h) {
  const b = new Uint8Array(w * h);
  for (let i = 0; i < b.length; i++) b[i] = a[i] > 0.5 ? 1 : 0;
  for (let x = 0; x < w; x++) b[x] = b[(h - 1) * w + x] = 0;
  for (let y = 0; y < h; y++) b[y * w] = b[y * w + w - 1] = 0;
  let live = true;
  while (live) {
    live = false;
    for (let s = 0; s < 2; s++) {
      const dl = [];
      for (let y = 1; y < h - 1; y++) {
        for (let x = 1; x < w - 1; x++) {
          const i = y * w + x;
          if (!b[i]) continue;
          const p2 = b[i - w], p3 = b[i - w + 1], p4 = b[i + 1], p5 = b[i + w + 1], p6 = b[i + w], p7 = b[i + w - 1], p8 = b[i - 1], p9 = b[i - w - 1];
          const n = p2 + p3 + p4 + p5 + p6 + p7 + p8 + p9;
          if (n < 2 || n > 6) continue;
          const c = (!p2 && p3) + (!p3 && p4) + (!p4 && p5) + (!p5 && p6) + (!p6 && p7) + (!p7 && p8) + (!p8 && p9) + (!p9 && p2);
          if (c !== 1) continue;
          if (s ? (p2 * p4 * p8 || p2 * p6 * p8) : (p2 * p4 * p6 || p4 * p6 * p8)) continue;
          dl.push(i);
        }
      }
      if (dl.length) live = true;
      dl.forEach((k) => { b[k] = 0; });
    }
  }
  return b;
}

// 字 → 灯管截面（中间 1，边上 0）。r 是管子半径
function tube(a, w, h, r) {
  const hw = w >> 1, hh = h >> 1, q = new Float32Array(hw * hh);
  for (let y = 0; y < hh; y++) for (let x = 0; x < hw; x++) { const i = y * 2 * w + x * 2; q[y * hw + x] = (a[i] + a[i + 1] + a[i + w] + a[i + w + 1]) / 4; }
  const s = skeleton(q, hw, hh), o = new Float32Array(w * h), R = Math.ceil(r);
  for (let y = 4; y < hh - 4; y++) {
    for (let x = 4; x < hw - 4; x++) {
      if (!s[y * hw + x]) continue;
      let sx = 0, sy = 0, n = 0;
      for (let v = -4; v <= 4; v++) for (let u = -4; u <= 4; u++) if (s[(y + v) * hw + x + u]) { sx += u; sy += v; n++; }
      const X = (x + sx / n) * 2 + 1, Y = (y + sy / n) * 2 + 1;
      for (let v = Math.max(0, Y - R - 1 | 0); v <= Math.min(h - 1, Y + R + 1); v++) {
        for (let u = Math.max(0, X - R - 1 | 0); u <= Math.min(w - 1, X + R + 1); u++) {
          const d = 1 - Math.hypot(u - X, v - Y) / r, i = v * w + u;
          if (d > o[i]) o[i] = d;
        }
      }
    }
  }
  return o;
}

// 一个字的墨形，居中撑满格子。st 是灯管那种拉宽的倍数
function glyph(make2d, ch, w, h, st, family) {
  const a = new Float32Array(w * h);
  if (!String(ch).trim()) return a;
  // 先在半大的纸上写一遍，量出字真正占的地方
  const S = Math.max(w, h), z = h * 0.45;
  const t = make2d(S, S);
  if (!t) return a;
  t.ctx.fillStyle = '#fff';
  t.ctx.textAlign = 'center';
  t.ctx.textBaseline = 'alphabetic';
  t.ctx.font = `${z}px ${family}`;
  t.ctx.fillText(ch, S / 2, S * 0.62);
  const d = t.ctx.getImageData(0, 0, S, S).data;
  let x0 = S, x1 = -1, y0 = S, y1 = -1;
  for (let y = 0, i = 3; y < S; y++) for (let x = 0; x < S; x++, i += 4) if (d[i] > 40) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  t.canvas.width = t.canvas.height = 1;
  if (x1 < 0) return a;
  const gw = (x1 - x0 + 1) * 2, gh = (y1 - y0 + 1) * 2, k = Math.min(1.25, w * 0.84 / gw, h * 0.84 / gh);
  const kx = st ? Math.min(k * st, w * 0.88 / gw) : k, ky = st ? Math.min(k * st, h * 0.9 / gh) : k;
  const q = make2d(w, h), c = q.ctx;
  c.fillStyle = '#fff';
  c.textAlign = 'center';
  c.textBaseline = 'alphabetic';
  c.font = `${h * 0.9}px ${family}`;
  c.translate(w / 2, h / 2);
  c.scale(kx, ky);
  c.fillText(ch, S - (x0 + x1 + 1), S * 1.24 - (y0 + y1 + 1));
  const e = c.getImageData(0, 0, w, h).data;
  for (let i = 0; i < a.length; i++) a[i] = e[i * 4 + 3] / 255;
  q.canvas.width = q.canvas.height = 1;
  return a;
}

const rgb = (c) => hex(c).map((v) => v / 255);

// Mat(st, { K, C, w, h, board, sheet, now, bad })。st 是 stage()；st.gl 没有就走 flat()
function Mat(st, o) {
  const { w, h, K, C } = o, N = w * h, cy = K === 'cyber', gl = st.gl;
  const gw = Math.ceil(w / 4), gh = Math.ceil(h / 4), hw = w >> 1, hh = h >> 1, ew = Math.ceil(w / 8), eh = Math.ceil(h / 8);
  const board = o.board, sheet = o.sheet, t00 = o.now();
  const me = {
    w, h, gw, gh, g: new Float32Array(N), l: new Float32Array(N), v: new Float32Array(N).fill(99), f: new Uint8Array(N),
    W: 0, I: 1, R: new Float32Array(gw * gh), Q: new Float32Array(gw * gh), C: [w / 2, h / 2], co: [], r: REACH[K], dirty: true,
  };
  let map = gl ? new Uint8Array(N * 4) : null;
  const F = new Uint8Array(gw * gh * 2), lit = new Uint8Array(hw * hh), E1 = new Float32Array(ew * eh), G = new Uint8Array(ew * eh * 2), dr = new Float32Array(32);
  let di = 0, ld = null, R0 = null, dead = false;
  noise();
  const pp = K === 'paper' ? (C.lt ? mixHex(C.bg, '#fffdf4', 0.62) : mixHex(C.bg, '#ffffff', 0.10)) : K === 'stardust' ? mixHex('#f6f4ee', C.bg, C.lt ? 0 : 0.05) : mixHex('#101219', C.lt ? '#2a2c36' : C.bg, 0.3);
  me.colors = { sheet: pp, neon: C.neon };

  let pr = null, qd = null, TX = null;
  if (gl) {
    pr = program(gl, VS, fs(K));
    qd = quad(gl);
    const nz = noise(), d = new Uint8Array(512 * 512 * 2);
    for (let i = 0; i < 262144; i++) { d[i * 2] = nz.fb[i] * 255; d[i * 2 + 1] = nz.wn[i] * 255; }
    TX = { M: tex(gl), F: tex(gl), N: tex(gl, null, { repeat: true }), L: tex(gl), G: tex(gl) };
    TX.N.set({ w: 512, h: 512, data: d, fmt: gl.LUMINANCE_ALPHA }, 2);
  }
  const put = (n, W, H, data, fmt) => { if (gl) TX[n].set({ w: W, h: H, data, fmt }, 'MFNLG'.indexOf(n)); };

  me.sync = () => {
    if (gl) {
      for (let i = 0, j = 0; i < N; i++, j += 4) { map[j] = me.g[i] * 255; map[j + 1] = me.l[i] * 255; const s = me.v[i] / UZ + 0.5; map[j + 2] = s < 0 ? 0 : s > 1 ? 255 : s * 255; map[j + 3] = me.f[i] * 255; }
      put('M', w, h, map, gl.RGBA);
      if (!cy) { put('L', 1, 1, new Uint8Array(1), gl.LUMINANCE); put('G', 1, 1, new Uint8Array(2), gl.LUMINANCE_ALPHA); }
    }
    if (cy) comps();
    me.dirty = true;
  };
  const each = (t, fn) => { for (let y = 0; y < gh; y++) for (let q = 0; q < gw; q++) if (t(q * 4 + 2, y * 4 + 2)) fn(y * gw + q); };
  me.wipe = (t) => { each(t, (i) => { me.R[i] = me.Q[i] = 0; }); me.dirty = true; };
  // 直接算摸过：重进时照原样摆好
  me.soak = (t) => { each(t, (i) => { me.R[i] = 1; }); me.co.forEach((c) => { if (c.px.some((p) => t((p % hw) * 2, (p / hw | 0) * 2))) { c.bad = false; c.die = -1; c.arr = null; c.t0 = Math.max(0, o.now() - 9); } }); me.dirty = true; };

  // ---- 手 ----
  me.touch = (X, Y, first) => {
    me.C = [X, Y];
    me.dirty = true;
    if (cy) { strike(X, Y); return; }
    if (K === 'stardust' && (first || !ld || Math.hypot(X - ld[0], Y - ld[1]) > 44)) { ld = [X, Y]; dr.set([X, Y, o.now() - t00, first ? 1 : 0.62], (di++ % 8) * 4); }
    const r = me.r / 2, cx = X / 4, cyy = Y / 4;
    for (let y = Math.max(0, cyy - r | 0); y < Math.min(gh, cyy + r + 1); y++) {
      for (let q = Math.max(0, cx - r | 0); q < Math.min(gw, cx + r + 1); q++) {
        const a = (q - cx) / r, b = (y - cyy) / r, z = 1 - a * a - b * b, i = y * gw + q;
        if (z <= 0) continue;
        if (K === 'survival') me.R[i] += (1 - me.R[i]) * z * 0.24; else me.Q[i] = Math.min(1, me.Q[i] + z * (K === 'paper' ? 0.3 : 0.2));
      }
    }
  };
  me.line = (a, b, c, d, first) => { const n = Math.max(1, Math.round(Math.hypot(c - a, d - b) / 18)); for (let i = 1; i <= n; i++) me.touch(mix(a, c, i / n), mix(b, d, i / n), first && i === 1); };
  me.cover = (t, st2) => {
    let a = 0, n = 0;
    const s = st2 || 1;
    if (cy) { me.co.forEach((c) => { for (let i = 0; i < c.px.length; i += 3) { const q = c.px[i]; if (t((q % hw) * 2, (q / hw | 0) * 2)) { n++; if (c.t0 >= 0 || c.spent) a++; } } }); return n ? a / n : 1; }
    for (let y = 0; y < gh; y += s) for (let q = 0; q < gw; q += s) if (t(q * 4 + 2, y * 4 + 2)) { n++; a += Math.min(1, me.R[y * gw + q] * 1.25); }
    return n ? a / n : 0;
  };

  // ---- 灯管通电：一段连着的管子是一条线路，电从碰到的地方往两头跑 ----
  function comps() {
    const old = me.co, own = new Int32Array(hw * hh).fill(-1), b = new Uint8Array(hw * hh);
    old.forEach((c, k) => { c.px.forEach((p) => { own[p] = k; }); });
    for (let y = 0; y < hh; y++) for (let X = 0; X < hw; X++) if (me.g[y * 2 * w + X * 2] > 0.12) b[y * hw + X] = 1;
    me.co = [];
    for (let i = 0; i < b.length; i++) {
      if (b[i] !== 1) continue;
      const px = [i], c = { t0: -1, spent: false, die: -1, bad: false };
      b[i] = 2;
      for (let q = 0; q < px.length; q++) {
        const p = px[q], x0 = p % hw;
        for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) { const z = p + v * hw + u; if (x0 + u < 0 || x0 + u >= hw || z < 0 || z >= b.length || b[z] !== 1) continue; b[z] = 2; px.push(z); }
      }
      if (px.length < 26) continue;
      c.px = px;
      let on = 0;
      if (old.length) for (let q = 0; q < px.length; q++) { const k = own[px[q]]; if (k >= 0 && old[k].t0 >= 0 && old[k].die < 0) on++; }
      if (o.bad) c.bad = o.bad(c, hw);
      if (!c.bad && on > px.length * 0.5) { c.t0 = Math.max(0, o.now() - 9); c.arr = null; }
      me.co.push(c);
    }
  }
  function run(c, s) {
    const id = new Map(), a = new Float32Array(c.px.length).fill(-1), q = [s];
    let mx = 0;
    c.px.forEach((p, i) => { id.set(p, i); });
    a[s] = 0;
    for (let k = 0; k < q.length; k++) {
      const i = q[k], p = c.px[i];
      for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) { const z = id.get(p + v * hw + u); if (z == null || a[z] >= 0) continue; a[z] = a[i] + (u && v ? 1.4 : 1); if (a[z] > mx) mx = a[z]; q.push(z); }
    }
    c.arr = a;
    c.sp = Math.max(420, mx / 0.6);
    c.end = mx / c.sp;
    c.t0 = o.now();
    c.die = c.bad ? c.t0 + c.end + 0.35 : -1;
    c.spent = false;
  }
  function strike(X, Y) {
    me.co.forEach((c) => {
      if (c.t0 >= 0) return;
      let b = me.r * me.r * 4, s = -1;
      for (let i = 0; i < c.px.length; i++) { const p = c.px[i], dx = (p % hw) * 2 - X, dy = (p / hw | 0) * 2 - Y, d = dx * dx + dy * dy; if (d < b) { b = d; s = i; } }
      if (s >= 0) run(c, s);
    });
  }
  me.strikeAll = (X, Y) => {
    me.co.forEach((c) => {
      c.bad = false;
      c.die = -1;
      if (c.t0 >= 0) return;
      let b = 1e9, s = 0;
      for (let i = 0; i < c.px.length; i += 2) { const p = c.px[i], d = Math.hypot((p % hw) * 2 - X, (p / hw | 0) * 2 - Y); if (d < b) { b = d; s = i; } }
      run(c, s);
      c.t0 += b / (w * 1.4);
    });
  };
  me.fail = (t) => { me.co.forEach((c, k) => { if (c.t0 >= 0 && t(c, hw)) c.die = o.now() + ((k * 7) % 10) / 40; }); };
  // 断网没交上：要交的那几格暗下来，再摸一遍就是再交一次
  me.dark = (t) => { me.co.forEach((c) => { if (t(c, hw)) { c.t0 = -1; c.die = -1; c.spent = false; } }); me.dirty = true; };
  // 答错整块坏一下：k 1 最坏，0 复原。墨和显影褪掉一片又回来
  me.hurt = (k) => {
    if (cy) return;
    if (k > 0 && !R0) R0 = me.R.slice();
    if (!R0) return;
    for (let i = 0; i < R0.length; i++) { const x = (i % gw) * 4, y = (i / gw | 0) * 4; me.R[i] = R0[i] * (1 - k * Math.min(1, 0.35 + fb(x * 1.3 + 40, y * 1.3) * 0.9)); }
    if (k <= 0) R0 = null;
    me.dirty = true;
  };

  function light(now) {
    lit.fill(0);
    E1.fill(0);
    let act = false;
    me.co.forEach((c, ci) => {
      if (c.t0 < 0) return;
      const t = now - c.t0;
      let al = 1;
      if (!c.arr) c.end = 0;
      if (t < c.end + 0.5) act = true;
      if (c.die >= 0) act = true;
      if (c.die >= 0 && now > c.die) { const e = now - c.die; al = e > 0.75 ? 0 : (Math.sin(e * 90 + ci) + Math.sin(e * 57)) > -0.2 + e * 1.6 ? 1 - e * 0.7 : 0.06; if (e > 0.75) { c.t0 = -1; c.spent = true; c.die = -1; return; } }
      for (let i = 0; i < c.px.length; i++) {
        const q = c.px[i];
        let b = al;
        if (c.arr) { const d = t - c.arr[i] / c.sp; if (d < 0) continue; if (d < 0.22) b *= (Math.sin(d * 130 + c.arr[i] * 0.02) > -0.3 ? 1 : 0.35); }
        lit[q] = b * 255;
        E1[((q / hw | 0) >> 2) * ew + ((q % hw) >> 2)] += b;
      }
    });
    if (!gl) return act;
    for (let i = 0; i < E1.length; i++) E1[i] = Math.min(1, E1[i] / 7);
    const a = blur(E1.slice(), ew, eh, 2, 2), b = blur(a.slice(), ew, eh, 9, 2);
    for (let i = 0; i < a.length; i++) { G[i * 2] = Math.min(255, a[i] * 330); G[i * 2 + 1] = Math.min(255, b[i] * 560); }
    put('L', hw, hh, lit, gl.LUMINANCE);
    put('G', ew, eh, G, gl.LUMINANCE_ALPHA);
    return act;
  }

  // ---- 时间 ----
  me.step = (dt, now) => {
    let act = false;
    const R = me.R, Q = me.Q;
    if (cy) act = light(now);
    else if (K !== 'survival') {
      const n = Math.max(1, Math.round(dt / 0.016));
      let mxq = 0;
      for (let s = 0; s < n; s++) {
        mxq = 0;
        if (K === 'paper') {
          for (let y = 1; y < gh - 1; y++) {
            for (let q = 1, i = y * gw + 1; q < gw - 1; q++, i++) {
              let a = Q[i];
              const b = (Q[i - 1] + Q[i + 1] + Q[i - gw] + Q[i + gw]) * 0.25;
              if (a < 0.003 && b < 0.003) continue;
              a += (b - a) * 0.34;
              a *= me.W > 0 ? 0.955 : 0.9945;
              Q[i] = a;
              if (a > mxq) mxq = a;
              const z = Math.min(1, a * 1.9);
              if (z > R[i]) R[i] += (z - R[i]) * 0.14;
            }
          }
        } else for (let i = 0; i < Q.length; i++) { if (Q[i] < 0.004) continue; Q[i] *= 0.985; if (Q[i] > mxq) mxq = Q[i]; R[i] += (1 - R[i]) * Q[i] * 0.035; }
      }
      act = mxq > 0.03;
      if (K === 'stardust') for (let i = 0; i < 8; i++) if (dr[i * 4 + 3] > 0 && now - t00 - dr[i * 4 + 2] < 2.6) act = true;
    }
    if (me.W > 0 && !cy) { const rd = me.W * 1.6 * w * 0.95; for (let y = 0; y < gh; y++) for (let q = 0; q < gw; q++) if (Math.hypot(q * 4 - me.C[0], y * 4 - me.C[1]) < rd) { const i = y * gw + q; R[i] += (1 - R[i]) * 0.14; } act = true; }
    return act || me.dirty;
  };
  me.draw = (now) => {
    if (dead) return;
    me.dirty = false;
    if (!gl) { flat(); return; }
    if (!cy) for (let i = 0; i < me.R.length; i++) { F[i * 2] = me.R[i] * 255; F[i * 2 + 1] = me.Q[i] * 255; }
    pr.use();
    put('F', gw, gh, F, gl.LUMINANCE_ALPHA);
    uniforms(gl, pr, { M: 0, F: 1, N: 2, L: 3, G: 4, Z: [w, h], S: [w, h], C: me.C, B: board, R: sheet, dr, T: now - t00, W: me.W, I: me.I, lt: C.lt ? 1 : 0, uz: UZ, cb: rgb(C.bg), ck: rgb(C.k), ca: rgb(cy ? C.neon : C.gold), cp: rgb(pp), cz: rgb('#7fd4ff') });
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    qd.draw();
  };

  // 没有 webgl：一半大小，一格一格算。看得清字、缺口、摸没摸过、补没补上
  let img = null;
  function flat() {
    const x = st.ctx, W = hw, H = hh;
    if (!img) img = st.make2d(W, H);
    const im = img.ctx.createImageData(W, H), d = im.data, P = hex(pp), k = hex(cy ? C.neon : K === 'stardust' ? '#141414' : C.k), gold = hex(cy ? '#7fd4ff' : C.gold), bare = K === 'survival';
    for (let y = 0; y < H; y++) {
      for (let X = 0; X < W; X++) {
        const px = X * 2, py = y * 2, i = py * w + px, j = (y * W + X) * 4, s = bare ? board : sheet;
        const inn = px >= s[0] && px < s[0] + s[2] && py >= s[1] && py < s[1] + s[3];
        const R = cy ? 0.16 + 0.84 * lit[y * W + X] / 255 : me.R[(py >> 2) * gw + (px >> 2)];
        const v = me.v[i], hole = v < 0 && !me.f[i], seam = Math.abs(v) < 2.5;
        let a = inn && !bare ? 1 : 0, c = P, t = Math.max(me.g[i], me.l[i] * 0.3) * R;
        if (hole) { t = 0; a *= 0.35; }
        if (bare) { c = k; a = Math.max(t, hole ? 0.1 : 0.05 * R); t = 0; }
        if (seam) { c = me.W > 0 ? gold : k; a = Math.max(a, 0.6); t = 0; }
        d[j] = mix(c[0], k[0], t); d[j + 1] = mix(c[1], k[1], t); d[j + 2] = mix(c[2], k[2], t); d[j + 3] = 255 * a * me.I;
      }
    }
    img.ctx.putImageData(im, 0, 0);
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.clearRect(0, 0, w, h);
    x.drawImage(img.canvas, 0, 0, w, h);
  }

  me.free = () => {
    if (dead) return;
    dead = true;
    if (gl) { Object.keys(TX).forEach((n) => TX[n].free()); qd.free(); pr.free(); }
    map = null;
    me.g = me.l = me.v = me.f = me.R = me.Q = me.co = null;
  };
  return me;
}

module.exports = { Mat, glyph, tube, blur, wn };
