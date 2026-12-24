'use strict';
// 画。o = { gl, make2d(w,h)→{canvas,ctx}, look, pal, dice, W, top, H, k }
//   画布盖住 top～H 这一段，宽 W；k 是字的贴图几倍，画布自己几倍不用管。着色器里的坐标一律是页面像素 × 2。
const { noise, hex, mix, mixHex } = require('../../q-kit/u.js');
const { program, quad, tex, uniforms } = require('../../q-kit/gl.js');
const { colors } = require('../../q-kit/colors.js');
const pen = require('../../q-kit/pen.js');
const { blur } = require('../../q-kit/mat.js');
const { middle } = require('../../q-kit/words.js');
const { VERT, frag } = require('./shaders.js');

const D = 2;   // 着色器里的单位，不是倍数
const WIRE = '#7fd4ff';
const BIG = 'CyMaShan,"STKaiti"';   // 短句用的大字

/** 这一题要用的颜色，照原型本题的 build */
function palette(look, pal, dice) {
  const c = colors(look, pal, dice);
  if (c.mat === 'cyber') return Object.assign(c, { board: mixHex('#101219', c.lt ? '#2a2c36' : c.bg, 0.3), lamp: c.neon, wire: WIRE, reply: '#b9bfca' });
  return Object.assign(c, { board: c.lt ? mixHex(c.bg, '#fffdf4', 0.62) : mixHex(c.bg, '#ffffff', 0.1), lamp: c.gold, wire: c.gold, reply: c.k });
}

const fontOf = (face) => (z, big) => (big ? `400 ${z}px ${BIG},${face}` : `600 ${z}px ${face}`);

const vec = (h) => hex(h).map((v) => v / 255);

function createDraw(o) {
  const { gl, W } = o;
  const tall = o.H - o.top;
  const mat = o.look === 'cyber' ? 'cyber' : 'paper';
  const c = palette(o.look, o.pal, o.dice);
  const font = fontOf(c.face);
  const prog = program(gl, VERT, frag(mat));
  const plate = quad(gl);
  const nz = noise();
  const grain = new Uint8Array(nz.n * nz.n * 2);
  for (let i = 0; i < nz.fb.length; i += 1) { grain[i * 2] = nz.fb[i] * 255; grain[i * 2 + 1] = nz.wn[i] * 255; }
  const maps = { M: tex(gl), B: tex(gl), O: tex(gl, { w: 1, h: 1, data: new Uint8Array(4) }), N: tex(gl, { w: nz.n, h: nz.n, data: grain, fmt: gl.LUMINANCE_ALPHA }, { repeat: true }) };

  /** 把每一句的字画成贴图：清楚的一张，糊开的两层放在小图里 */
  function ink(g) {
    const w = Math.floor(W * o.k);
    const h = Math.floor(tall * o.k);
    const full = o.make2d(w, h);
    const x = full.ctx;
    x.setTransform(o.k, 0, 0, o.k, 0, 0);
    x.fillStyle = '#fff';   /* ds-ok 画布里的材料色 */
    g.rows.forEach((q) => {
      let y = q.cy - q.h / 2 - o.top;
      q.lines.forEach((l) => {
        pen.fill(x, l.t, g.mid ? (W - l.w) / 2 : g.left || 44, y + l.h * (l.big ? 0.8 : 0.74), font(l.z, l.big));
        y += l.h;
      });
    });
    maps.M.set({ w, h, data: new Uint8Array(x.getImageData(0, 0, w, h).data.buffer) });
    const qw = Math.ceil(W / 2);
    const qh = Math.ceil(tall / 2);
    const small = o.make2d(qw, qh);
    small.ctx.drawImage(full.canvas, 0, 0, w, h, 0, 0, qw, qh);
    const px = small.ctx.getImageData(0, 0, qw, qh).data;
    const a = new Float32Array(qw * qh);
    for (let i = 0; i < a.length; i += 1) a[i] = px[i * 4 + 3] / 255;
    const near = blur(a, qw, qh, 2, 2).slice();
    const far = blur(a, qw, qh, 8, 2);
    const both = new Uint8Array(qw * qh * 2);
    for (let i = 0; i < a.length; i += 1) { both[i * 2] = Math.min(255, near[i] * 330); both[i * 2 + 1] = Math.min(255, far[i] * 480); }
    maps.B.set({ w: qw, h: qh, data: both, fmt: gl.LUMINANCE_ALPHA });
    [full, small].forEach((s) => { s.canvas.width = 1; s.canvas.height = 1; });
  }

  const sl = new Float32Array(32);
  const st = new Float32Array(32);
  const pl = new Float32Array(8);
  // bare：字已经交给页面，画布这一格不写
  function paint(g, height, bare) {
    const c0 = Math.floor(g.rows[0].y0 - g.EDGE - 26);   // 原型画布从这里开始
    const y = (v) => (v - c0) * D;
    const { n, EDGE } = g;
    const last = g.rows[n - 1];
    const inset = g.inset || 0;
    pl.fill(0);
    sl.fill(0);
    st.fill(0);
    g.rows.forEach((q, i) => {
      if (g.out) pl[i] = (q.pull + (q.shake || 0)) * g.out * D;
      sl.set([y(q.y), y(q.y + height(q)), y(q.y0), q.H * D], i * 4);
      st.set([Math.min(1, q.s), q.fail, q.win, g.one === q ? g.press : 0], i * 4);
    });
    sl.set([y(g.y0), y(g.rows[0].y), 0, EDGE * D], n * 4);
    sl.set([y(last.y + height(last)), y(g.y1), 0, EDGE * D], n * 4 + 4);
    st[n * 4] = 2;
    st[n * 4 + 4] = 2;
    prog.use();
    uniforms(gl, prog, {
      M: (bare ? maps.O : maps.M).bind(0), B: maps.B.bind(1), N: maps.N.bind(2),
      S: [W * D, tall * D], Z: (c0 - o.top) * D, R: [(12 + inset) * D, y(g.y0), (W - 24 - inset * 2) * D, (g.y1 - g.y0) * D], J: [y(g.jaw[0]), y(g.jaw[1]), 0, 0], sl, st, pl,
      P: [g.stretch, (g.mid ? W / 2 : g.left || 44) * D, g.spill],
      T: g.time || 0, I: g.shown, lt: c.lt ? 1 : 0, sz: Math.min(1, Math.max(0, (g.plan.z - 12) / 24)), W: g.glow, K: g.press, A: Math.min(1, g.dust),
      cb: vec(c.bg), ck: vec(c.k), ca: vec(c.lamp), cp: vec(c.board), cz: vec(c.wire),
    });
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    plate.draw();
  }

  /** 停稳以后交给页面的字，照 ink() 和着色器里墨的深浅。城市的字是一根根灯管，页面写不出来 */
  function words(g) {
    if (mat === 'cyber' || g.state || g.over || g.shown < 1 || g.rows.some((q) => q.s > 0 || q.k !== 1 || (q.fail > 0 && q.fail < 1))) return null;
    const sz = Math.min(1, Math.max(0, (g.plan.z - 12) / 24));
    const out = [];
    g.rows.filter((q) => !q.fail).forEach((q) => {
      const pull = (q.pull || 0) * (g.out || 0);
      const a = Math.min(1, mix(0.94 - 0.22 * sz, 1.08, Math.min(1, pull / 30))) * 0.95;
      let y = q.cy - q.h / 2;
      q.lines.forEach((l) => {
        const [, w, f] = /^(\d+) \S+ (.+)$/.exec(font(l.z, l.big));
        out.push({ t: l.t, x: (g.mid ? (W - l.w) / 2 : g.left || 44) + pull, y: y + l.h * (l.big ? 0.8 : 0.74), z: l.z, f, w, c: c.k, a });
        y += l.h;
      });
    });
    return out.some((l) => middle(l.f) === null) ? null : out;
  }

  return {
    words,
    colors: c,
    ink,
    paint,
    /** 成品在页面里的位置，连着外面一圈光 */
    box(g) {
      const m = mat === 'cyber' ? 20 : 18;
      const x = Math.max(0, 12 - m);
      const top = Math.max(o.top, g.y0 - m);
      return { x, y: top, w: W - x * 2, h: Math.min(o.H, g.y1 + m) - top };
    },
    free() {
      Object.keys(maps).forEach((n) => maps[n].free());
      prog.free();
      plate.free();
    },
  };
}

module.exports = { createDraw, palette, fontOf };
