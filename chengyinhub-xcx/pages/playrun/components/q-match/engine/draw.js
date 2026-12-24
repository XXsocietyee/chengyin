'use strict';
// 连线的两种画法：WebGL（照原型），和拿不到 WebGL 时的二维。都是 { paint(model), shot(框) → 成品图路径, free() }
const { hex, mixHex, noise, smooth } = require('../../q-kit/u.js');
const { program, quad, tex, uniforms } = require('../../q-kit/gl.js');
const { shot } = require('../../q-kit/shot.js');
const { middle } = require('../../q-kit/words.js');
const { colors } = require('../../q-kit/colors.js');
const pen = require('../../q-kit/pen.js');
const { VS, frag } = require('./glsl.js');
const { D, X0, edges, setType, atlas } = require('./type.js');

const ROW = { RR: 'R', NR: 'near', BD: 'bad', BL: 'bl', WT: 'wet', CY: 'cy', FL: 'fl' };
const rgb = (h) => hex(h).map((v) => v / 255);

// 谁压着谁：拎起来的在最上面；没连上的错开压，一条在上一条在下，影子有的落上去有的落下来（原型按乱序压）；
// 连上的从上往下，长合以后行缝不漏影子
const lie = (s) => (s.done ? s.home : s.i % 2 ? -1 : 99);
const piled = (S) => S.slice().sort((a, b) => a.up - b.up || lie(a) - lie(b) || a.y - b.y);

/** 相纸：下面那条后画，会把上面那条的影子盖住，漂开的缝里只剩底色。次序不动，把影子补上。
    → 每一条上面挨着谁：[横差, 竖差（画布像素，负的是缝）, 影子落上来多重, 缝里垫纸多实]；上面没有就不给。R(s) = 这一条长合走了多远 */
function shade(S, H, R) {
  const L = piled(S);
  return S.map((s) => {
    const a = S.find((q) => q.slot === s.slot - 1);
    if (!a) return null;
    const dy = (a.y + H - s.y) * D;
    const one = a.done && s.done ? 1 - Math.min(1, Math.min(R(a), R(s)) / 300) : 1;    // 都连上了，影子跟着长合淡掉
    const low = L.indexOf(a) < L.indexOf(s) ? (1 - s.up) * (1 - smooth(16, 40, Math.abs(dy))) * a.al * one : 0;     // 上面那条后画的，影子自己就落上来了
    return [(a.x - s.x) * D, dy, low, (1 - Math.max(a.up, s.up)) * (1 - smooth(8, 18, Math.abs(dy))) * a.al];
  });
}

/** 料子的颜色 pp、字的颜色 ci */
function paints(C) {
  const { mat, bg, ink, lt } = C;
  const pp = {
    paper: () => (lt ? mixHex(bg, '#fffdf4', 0.68) : mixHex(bg, '#ffffff', 0.12)),
    survival: () => mixHex(bg, ink, lt ? 0.16 : 0.17),
    cyber: () => mixHex('#12141b', bg, 0.32),
    stardust: () => mixHex('#f2efe8', bg, lt ? 0 : 0.05),
  }[mat]();
  const ci = mat === 'cyber' ? mixHex(ink, bg, 0.12) : mat === 'survival' && !lt ? mixHex(ink, bg, 0.05) : ink;
  const flat = mat === 'stardust' ? mixHex(pp, '#000000', 0.88) : ci;   // 相纸是白的，没显影时字是黑的
  return { pp, ci, flat, gold: lt ? '#7d5410' : C.gold };
}

/** o = { st, look, pal, T 两边的字, N, H, w, xs, sw, half, side:{N, lw, rw 左右各多宽, small}, y 第一行的顶在画布里多低 } */
function openGl(o) {
  const { st, N, H } = o;
  const { gl } = st;
  const C = colors(o.look, o.pal, o.dice);
  const P = paints(C);
  const prog = program(gl, VS, frag(o.look));
  const q = quad(gl);
  const LA = gl.LUMINANCE_ALPHA;
  const no = noise();
  const nd = new Uint8Array(no.n * no.n * 2);
  for (let i = 0; i < no.fb.length; i += 1) { nd[i * 2] = no.fb[i] * 255; nd[i * 2 + 1] = no.wn[i] * 255; }
  const R1 = (X0 + o.sw) * D;
  const A = atlas(st.make2d, o.T, N, C.mat, o.half, H, C.face, o.side, st.still);
  const Tx = [
    tex(gl, { w: no.n, h: no.n, data: nd, fmt: LA }, { repeat: true }),
    tex(gl, { w: A.W, h: A.H, data: A.data, fmt: LA }),
    tex(gl, { w: 1024, h: 1, data: edges(C.mat, H, R1 + 52), fmt: LA }),
  ];
  Tx.forEach((t, i) => t.bind(i));
  const none1 = tex(gl);
  none1.set({ w: 1, h: 1, data: new Uint8Array(2), fmt: LA }, 3);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.clearColor(0, 0, 0, 0);
  prog.use();
  uniforms(gl, prog, {
    NZ: 0, X: 1, E: 2, S: [st.w * D, st.h * D], XZ: [A.w, A.h], XX: o.xs * D, R1, H: H * D, Nn: N, cw: A.cw, lt: C.lt ? 1 : 0,
    ck: rgb(C.k), ca: rgb(C.neon), cp: rgb(P.pp), ci: rgb(P.ci), cr: rgb(C.acc), cg: rgb(P.gold),
  });
  const box = (x, y, w, h) => { uniforms(gl, prog, { V: [x, y, w, h] }); q.draw(); };
  const six = new Float32Array(6);
  const rows = (z, ts) => {
    Object.keys(ROW).forEach((k) => { six.fill(0); z.forEach((v, i) => { six[i] = v[ROW[k]] * (k === 'CY' ? D : 1); }); uniforms(gl, prog, { [k]: six }); });
    six.fill(0);
    z.forEach((v, i) => { six[i] = v.ts * ts[i]; });
    uniforms(gl, prog, { TS: six });
  };
  const none = { R: 0, near: 0, bad: 0, bl: 0, wet: 0, ts: 0, cy: H / 2, fl: 1, mode: 0 };

  return {
    /** 停稳以后交给页面的字。末世的字是刻出来的、相纸一直轻轻漂着，都留在画布里；连上过的行墨色变了，也留着 */
    words({ g }, top) {
      const mid = middle(C.face);
      if ((C.mat !== 'paper' && C.mat !== 'cyber') || mid === null || g.al < 1 || g.fin || g.ox || g.lx || g.R.some((r) => r.t || r.bad) || g.S.some((s) => s.up || s.fade < 1 || s.al < 1)) return null;
      const f = A.F;
      const out = [];
      const say = (n, x, y, more) => f.l[n].forEach((t, k) => out.push(Object.assign({ t, x: x - (C.mat !== 'cyber' && /^[「『（《“‘]/.test(t) ? f.z * 0.46 : 0), y: top + o.y + y + H / 2 + (k - (f.l[n].length - 1) / 2) * f.lh + f.z * 0.05 + mid * f.z, z: f.z, f: C.face, w: 500, c: C.mat === 'cyber' ? P.ci : C.k, a: 0.85 }, more)));
      g.R.forEach((r, k) => say(k, X0 + f.pad, k * H));
      g.S.forEach((s) => say(N + s.i, o.xs + 19 + s.x, s.y, { r: s.r, at: [o.xs + o.side.rw / 2 + s.x, top + o.y + s.y + H / 2] }));
      return out;
    },
    paint(m, bare) {
      uniforms(gl, prog, { X: bare ? 3 : 1 });
      const { g } = m;
      const z = g.R.map((r) => m.look(r));
      const oy = o.y * D;
      const HH = H * D;
      gl.viewport(0, 0, st.canvas.width, st.canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT);
      uniforms(gl, prog, {
        dr: g.dr, T: g.T, fa: g.fa, fc: [o.xs * D, g.fy * D],
        side: 0, hm: 0, tr: 0, nb: [0, 0, 0, 0], O: [(g.ox + g.lx) * D, oy], Cc: [0, 0], rot: 0, up: 0, al: g.al, gap: 0, mode: 0,
        fl: Math.sin(g.T * 61) + Math.sin(g.T * 37) > -0.5 ? 0.85 : 0.2,
      });
      rows(z, A.sh);
      box((X0 - 22) * D, oy - 44, (o.xs - X0 + 60) * D, N * HH + 100);
      const zero = [0, 0, 0, 0];
      const nb = C.mat === 'stardust' ? shade(g.S, H, (s) => (s.on ? z[s.on.k].R : 0)) : [];
      const set = (s, home) => uniforms(gl, prog, { side: 1, hm: home, O: [(g.ox + s.x) * D, oy + (s.y - home * H) * D], Cc: [(o.xs + o.side.rw / 2) * D, (home + 0.5) * HH], rot: s.r });
      if (nb.length) rows([none], [0]);
      nb.forEach((q, i) => {      // 先在缝底下垫一窄条纸，影子才有地方落
        const s = g.S[i];
        if (!q || q[3] < 0.01 || s.al < 0.01) return;
        set(s, s.home);
        uniforms(gl, prog, { nb: q, al: s.al });
        box((o.xs + g.ox + s.x) * D - 20, oy + s.y * D - 40, o.side.rw * D + 40, 64);
      });
      piled(g.S).forEach((s) => {
        if (s.al < 0.01) return;
        const v = (s.on && z[s.on.k]) || (g.R.some((r) => r.s === s) && z[s.slot]) || none;
        const q = nb[s.i];
        rows([v], [A.sh[N + s.i]]);
        const near = v.near > 0 ? 66 * D : 30 * D;
        const one = (home, al) => {
          set(s, home);
          uniforms(gl, prog, { tr: s.i - home, up: s.up, al, gap: Math.max(0, s.x) * D, mode: v.mode, nb: q ? [q[0], q[1], q[2], 0] : zero });
          box((o.xs + g.ox + s.x) * D - near, oy + s.y * D - 60, o.side.rw * D + near + 60, HH + 136);
        };
        if (s.fade < 1) one(s.was, s.al);
        one(s.home, s.al * s.fade);
      });
    },
    shot: (b) => shot(st, b),
    lines: A.F,
    free() { Tx.concat(none1).forEach((t) => t.free()); q.free(); prog.free(); },
  };
}

function openFlat(o) {
  const { st, N, H } = o;
  const c = st.ctx;
  const C = colors(o.look, o.pal, o.dice);
  const P = paints(C);
  const F = setType(c, o.T, C.mat, o.half, H, C.face, o.side);
  const E = edges(C.mat, H, (X0 + o.sw) * D + 52);
  const side = (y) => (E[Math.min(1023, Math.max(0, Math.round((y / H) * 1023))) * 2] / 255 - 0.5) * 32;
  const glow = { paper: C.k, survival: P.gold, stardust: C.k, cyber: C.neon }[C.mat];
  // 一块：左边一行，或右边一条，茬口照样是撕开的
  const piece = (x0, x1, y, tear) => {
    c.beginPath();
    c.moveTo(tear < 0 ? x1 : x0, y + 1);
    for (let i = 0; i <= 24; i += 1) c.lineTo((tear < 0 ? x0 : x1) + side((i / 24) * H), y + 1 + (i / 24) * (H - 2));
    c.lineTo(tear < 0 ? x1 : x0, y + H - 1);
    c.closePath();
    c.fill();
  };
  const say = (n, x, y, dark) => {
    const l = F.l[n];
    const f = `500 ${F.z}px ${C.face}`;
    c.textBaseline = 'middle';
    c.fillStyle = dark;
    l.forEach((t, k) => pen.fill(c, t, x, y + H / 2 + (k - (l.length - 1) / 2) * F.lh, f));
  };
  return {
    paint(m) {
      const { g } = m;
      const z = g.R.map((r) => m.look(r));
      c.clearRect(0, 0, st.w, st.h);
      c.save();
      c.translate(g.ox, o.y);
      g.R.forEach((r, k) => {
        c.globalAlpha = g.al;
        c.fillStyle = P.pp;
        piece(X0 + g.lx, o.xs + g.lx, k * H, 1);
        say(k, X0 + F.pad + g.lx, k * H, P.flat);
      });
      piled(g.S).forEach((s) => {
        if (s.al < 0.01) return;
        const v = (s.on && z[s.on.k]) || (g.R.some((r) => r.s === s) && z[s.slot]) || {};
        c.globalAlpha = s.al * (1 - 0.35 * (v.bad || 0));
        c.fillStyle = s.up > 0.05 ? mixHex(P.pp, P.ci, 0.12 * s.up) : P.pp;
        piece(o.xs + s.x, X0 + o.sw + s.x, s.y, -1);
        say(N + s.i, o.xs + 19 + s.x, s.y, P.flat);
        // 贴着在等：细线一明一暗；咬住了：整条实线
        const on = v.R > 0 ? 1 : v.near > 0 && !v.bad ? 0.55 * (s.on ? v.near * v.fl : v.near) : 0;
        if (on) {
          c.globalAlpha = s.al * on;
          c.strokeStyle = glow;
          c.lineWidth = v.R > 0 ? 3 : 1.5;
          c.beginPath();
          for (let i = 0; i <= 24; i += 1) c.lineTo(o.xs + s.x / 2 + side((i / 24) * H), s.y + (i / 24) * H);
          c.stroke();
        }
      });
      c.restore();
    },
    shot: (b) => shot(st, b),
    lines: F,
    free() {},
  };
}

const openPen = (o) => (o.st.gl ? openGl(o) : openFlat(o));
module.exports = { openPen, piled, shade };
