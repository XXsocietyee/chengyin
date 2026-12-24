'use strict';
// 画。o = { gl, make2d, look, pal, W, top, H, k }：画布盖住 top～H 这一段。st 是 stage() 的结果；没给就按 k 倍（截图用）。状态在 model.js，坐标都是页面像素。
const { noise, hex, mixHex } = require('../../q-kit/u.js');
const { program, quad, tex, uniforms } = require('../../q-kit/gl.js');
const { colors } = require('../../q-kit/colors.js');
const pen = require('../../q-kit/pen.js');
const { skin } = require('../../../skins/index.js');
const { SMALL } = require('../../q-kit/break.js');
const { punct } = require('./type.js');
const G = require('./shaders.js');

const HAND = 'CyMaShan,"STKaiti","KaiTi",serif';
const SOFT = { stardust: 13, paper: 9, survival: 4, cyber: 4 };
const WET = { stardust: 1.1, paper: 1.5, survival: 0.2, cyber: 0.3 };
const BINS = 128;
const ROWS = 64;
const vec = (h) => hex(h).map((v) => v / 255);
/** 提示的字色：浅底用 skins 给的加深色，还没给就按原型；深底照原型 */
const hintInk = (look, pal, C, dice) => (C.lt && skin(look, pal, dice).tipText) || mixHex(look === 'cyber' ? C.acc : C.gold, C.ink, 0.25);

function createDraw(o) {
  const { gl, W, top } = o;
  const tall = o.H - top;
  const C = colors(o.look, o.pal, o.dice);
  const hint = hintInk(o.look, o.pal, C, o.dice);
  const cy = o.look === 'cyber';
  const R = [W, tall];
  const D = 2;                       // 着色器里的单位
  const k = o.st ? o.st.still : o.k;   // 写字的底图几倍
  const w = Math.floor(W * k);
  const h = Math.floor(tall * k);
  const tw = Math.floor(W * D);        // 灯管取中线数的是格子，一直按 2 倍做
  const th = Math.floor(tall * D);
  const hw = Math.round(W / 2);
  const hh = Math.round(tall / 2);
  const bag = [];
  const own = (x) => { bag.push(x); return x; };
  const target = (a, b) => { const t = own(tex(gl, { w: a, h: b, data: null })); const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.t, 0); own({ free: () => gl.deleteFramebuffer(f) }); return { t, f, w: a, h: b }; };
  const plate = own(quad(gl));
  const pr = { main: own(program(gl, G.VS, G.frag(o.look))), dot: own(program(gl, G.DOT_VS, G.DOT_FS)), field: own(program(gl, G.FIELD_VS, G.FIELD_FS)), blur: own(program(gl, G.PASS, G.BLUR)) };
  if (cy) { pr.thin = own(program(gl, G.PASS, G.THIN)); pr.line = own(program(gl, G.PASS, G.LINE)); pr.tube = own(program(gl, G.PASS, G.TUBE)); }
  const nz = noise();
  const grain = new Uint8Array(nz.n * nz.n * 2);
  for (let i = 0; i < nz.fb.length; i += 1) { grain[i * 2] = nz.fb[i] * 255; grain[i * 2 + 1] = nz.wn[i] * 255; }
  const N = own(tex(gl, { w: nz.n, h: nz.n, data: grain, fmt: gl.LUMINANCE_ALPHA }, { repeat: true }));
  const page = own(tex(gl));
  const marks = own(tex(gl, null, { nearest: true }));
  const F = target(hw, hh);
  const B0 = target(hw, hh);
  const B = target(hw, hh);
  const X = cy ? [target(tw, th), target(tw, th), target(tw, th)] : null;
  const quads = gl.createBuffer();
  const dots = gl.createBuffer();
  own({ free: () => { gl.deleteBuffer(quads); gl.deleteBuffer(dots); } });
  let T = page;
  let seen = -1;

  const onto = (t) => { gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.f : null); gl.viewport(0, 0, t ? t.w : gl.drawingBufferWidth, t ? t.h : gl.drawingBufferHeight); gl.disable(gl.BLEND); };
  const pass = (to, p, vals, src, src2) => { onto(to); p.use(); if (src2) src2.bind(1); src.bind(0); uniforms(gl, p, Object.assign({ T: 0, P: 1 }, vals)); plate.draw(); };

  // 所有字画成一张底图：红=故事，绿=没写的选项，蓝=手写。手写体每个字的大小、斜度、高低都不一样
  function ink(x, r) {
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    if (r.k !== 'p') {
      const font = `${r.wt} ${r.fs}px ${C.face}`;
      x.fillStyle = r.k === 'o' ? '#0f0' : '#f00';   // ds-ok 通道，不是颜色
      r.lines.forEach((l) => l.cs.forEach((q) => pen.fill(x, q.c, l.x + q.x + q.w / 2, l.y - top + r.lh / 2 + 1, font)));
    }
    if (r.k !== 'o' && r.k !== 'p') return;
    let sd = 11;
    Array.from(r.text).forEach((q) => { sd = (sd * 31 + q.charCodeAt(0)) % 99991; });
    const rn = () => { sd = (sd * 16807 + 11) % 2147483647; return sd / 2147483647; };
    x.fillStyle = '#00f';   // ds-ok 通道，不是颜色
    r.lines.forEach((l) => l.cs.forEach((q) => {
      const k = punct(q.c) ? 1 : 1.12 + rn() * 0.1;
      x.save();
      x.translate(l.x + q.x + q.w / 2, l.y - top + r.lh / 2 + (rn() - 0.5) * 2.2);
      x.rotate((rn() - 0.5) * 0.07);
      pen.fill(x, q.c, 0, 1, `${r.fs * k}px ${HAND}`);
      x.restore();
    }));
  }
  let paper = null;
  function bake(z) {
    if (!paper) paper = o.make2d(w, h);
    const x = paper.ctx;
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.globalCompositeOperation = 'source-over';
    x.fillStyle = '#000';   // ds-ok 通道，不是颜色
    x.fillRect(0, 0, w, h);
    x.globalCompositeOperation = 'lighter';
    x.setTransform(k, 0, 0, k, 0, 0);
    z.runs.forEach((r) => ink(x, r));
    page.set({ w, h, data: new Uint8Array(x.getImageData(0, 0, w, h).data.buffer) });
    const d = [1 / tw, 1 / th];
    T = page;
    if (cy) {
      let from = page;
      for (let i = 0; i < 18; i += 1) { pass(X[i % 2], pr.thin, { d, s: i % 2 }, from); from = X[i % 2].t; }
      pass(X[0], pr.line, { d }, from);
      pass(X[2], pr.tube, { d, r: 1.6 * D }, page, X[0].t);
      T = X[2].t;
    }
    pass(B0, pr.blur, { d: [1 / hw, 0], k: [1, 1, 1], one: 1 }, T);
    pass(B, pr.blur, { d: [0, 1 / hh], k: cy ? [2.04, 2.98, 1.57] : [1.137, 1.57, 1.57], one: 0 }, B0.t);
  }

  // 写到哪、停多久、多久以前、退掉多少
  const px = new Uint8Array(BINS * ROWS * 4);
  let quad6 = new Float32Array(0);
  function field(z, now) {
    const wet = WET[o.look];
    const beat = Math.floor(now * 22);
    const out = [];
    let row = 0;
    z.runs.forEach((r, ri) => {
      const hd = r.k === 'o' || r.k === 'p';
      const ex = !hd ? 0 : o.look !== 'survival' ? z.ex : o.W < SMALL ? Math.min(z.ex, r.fs * 0.14) : 0;   // 小屏：手写的字比印刷的高，纸片上下也多盖一点
      let gone = r.gone;
      if (cy && r.k === 'o' && gone > 0.02 && gone < 0.99) { const v = Math.sin(beat * 12.9898 + ri * 78.2) * 43758.5; gone = v - Math.floor(v) < gone * 0.85 ? 0.9 : gone * 0.55; }
      r.lines.forEach((l, li) => {
        const first = li === 0;
        const last = li === r.lines.length - 1;
        const y0 = l.y - top - (first ? ex : 0);
        const y1 = l.y - top + r.lh + (last ? ex : 0);
        if (row >= ROWS) return;
        const b0 = Math.floor(l.a0 / 4);
        const n = Math.min(BINS - 1, Math.floor((l.a0 + l.w) / 4) - b0);
        for (let i = 0; i <= n; i += 1) {
          const at = Math.min(r.dw.length - 1, b0 + i);
          const age = now - r.tw[at];
          const j = (row * BINS + i) * 4;
          px[j] = Math.min(1, r.dw[at]) * 255;
          px[j + 1] = age > wet * 6 ? 0 : Math.exp(-Math.max(0, age) / wet) * 255;
        }
        const x0 = hd ? 6 : l.x - 4;
        const x1 = Math.min(W, l.x + l.w + (hd ? 18 : 4));
        [[x0, y0], [x1, y0], [x0, y1], [x0, y1], [x1, y0], [x1, y1]].forEach((q) => out.push(q[0], q[1], l.x, l.w, l.a0, r.s, r.L, gone, row, hd ? 1 : 0, l.y - top, r.lh, y0, y1, first ? 1 : 0, last ? 1 : 0));
        row += 1;
      });
    });
    marks.set({ w: BINS, h: ROWS, data: px }, 0);
    onto(F);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const p = pr.field;
    p.use();
    uniforms(gl, p, { R, W: 0, so: SOFT[o.look], stone: o.look === 'survival' ? 1 : 0 });
    if (quad6.length !== out.length) quad6 = new Float32Array(out.length);
    quad6.set(out);
    gl.bindBuffer(gl.ARRAY_BUFFER, quads);
    gl.bufferData(gl.ARRAY_BUFFER, quad6, gl.DYNAMIC_DRAW);
    const on = [['a', 2, 0], ['l', 4, 2], ['m', 4, 6], ['n', 4, 10], ['e', 2, 14]].map(([k, size, off]) => { const at = gl.getAttribLocation(p.p, k); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, size, gl.FLOAT, false, 64, off * 4); return at; });
    gl.drawArrays(gl.TRIANGLES, 0, out.length / 16);
    on.forEach((at) => at && gl.disableVertexAttribArray(at));
  }

  // keep：这一帧要存成图。灯光是加上去的，比自己的不透明度还亮，存成 png 会褪成白的，先把不透明度补够
  function paint(z, now, keep) {
    if (z.v !== seen) { seen = z.v; bake(z); }
    field(z, now);
    onto(null);
    const p = pr.main;
    p.use();
    [T, B.t, F.t, N, page].forEach((t, i) => t.bind(i));
    uniforms(gl, p, { U: 4 });
    const gp = z.prev && z.st !== 'fin' ? [z.prev.y - top - 14, z.prev.y - top + z.prev.h + 14] : [-99, -99];
    const rp = z.rp.slice();
    for (let i = 0; i < 6; i += 1) rp[i * 4 + 1] -= top;
    uniforms(gl, p, { R, T: 0, B: 1, F: 2, N: 3, t: now - z.t0, S: z.S, Y: z.Y + z.S + top, G: Math.max(z.G, z.pulse), lt: C.lt ? 1 : 0, al: 1, sv: keep ? 1 : 0, C: [z.C[0], z.C[1] - top], hy: [z.hy[0] - top, z.hy[1] - top], gp, rp,
      cb: vec(C.bg), ci: vec(C.ink), ck: vec(C.k), ca: vec(cy ? C.acc : C.gold), cn: vec(C.neon), ch: vec(hint) });
    plate.draw();
    if (!z.pt.length) return;
    const d = new Float32Array(z.pt.length * 4);
    z.pt.forEach((q, i) => d.set([q.x, q.y - top - (z.S - q.S), q.r * (o.st ? o.st.dpr : o.k), q.a], i * 4));
    const s = pr.dot;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    s.use();
    gl.bindBuffer(gl.ARRAY_BUFFER, dots);
    gl.bufferData(gl.ARRAY_BUFFER, d, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
    uniforms(gl, s, { R, c: vec(cy ? '#ffe9d8' : C.k), rd: cy ? 1 : 0 });
    gl.drawArrays(gl.POINTS, 0, z.pt.length);
  }
  return { paint, C, free: () => { bag.forEach((x) => x.free()); bag.length = 0; } };
}

module.exports = { createDraw, hintInk };
