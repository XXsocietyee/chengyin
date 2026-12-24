// 把 model 的 G 画出来。有 webgl 用原型的着色器；没有就退成二维画布，题照样能做完。
const { clamp, mix, hex, mixHex, noise } = require('../q-kit/u.js');
const { stage, offscreen } = require('../q-kit/stage.js');
const { stillScale } = require('../../core/canvas.js');
const { shot } = require('../q-kit/shot.js');
const pen = require('../q-kit/pen.js');
const { program, quad, tex, uniforms } = require('../q-kit/gl.js');
const { colors } = require('../q-kit/colors.js');
const { SMALL } = require('../q-kit/break.js');
const { skin } = require('../../skins/index.js');
const { D, NAME, makeField, fillField, calm } = require('./layout.js');
const { VS, source, LAYER, ROWS } = require('./glsl.js');
const { middle } = require('../q-kit/words.js');

const NEON = { default: '#ff3f6c', white: '#ff4f5e', blue: '#ff4f8b', red: '#ff7a2f', yellow: '#ff4d6d' };

// 纸、字、两边的光，和原型 colors(x) 同一套算法
function tones(look, pal, dice) {
  const C = colors(look, pal, dice);
  const t = { C, look: C.mat, lt: C.lt, face: C.face, tb: 1, bad: skin(look, pal, dice).badText };
  if (C.mat === 'paper') return Object.assign(t, { cp: C.lt ? mixHex(C.bg, '#fffdf4', 0.62) : mixHex(C.bg, '#ffffff', 0.11), ck: C.k, ca: C.gold, cb: C.gold, ct: C.lt ? '#b9cad3' : '#ffd08a', tb: C.lt ? 1 : 1.62 });
  if (C.mat === 'survival') return Object.assign(t, { cp: C.lt ? mixHex(C.bg, C.ink, 0.2) : mixHex(mixHex(C.bg, '#2b3238', 0.6), '#a9b0ae', 0.3), ck: C.k, ca: C.lt ? '#c8912c' : '#f0b950', cb: C.gold, ct: C.gold });
  if (C.mat === 'cyber') return Object.assign(t, { cp: mixHex('#171a26', C.lt ? '#343847' : C.bg, 0.35), ck: '#ffffff', ca: NEON[C.pal] || NEON.default, cb: '#35b6ff', ct: C.gold });
  return Object.assign(t, { cp: '#f4f2ec', ck: '#111111', ca: C.gold, cb: C.gold, ct: C.gold, pin: ['#141413', '#dad8d2'] });
}
const vec = (c, k) => hex(c).map((v) => v / 255 * (k || 1));

let mc = null;
const widths = new Map();
function measure(f, t) {
  const key = f + t;
  if (widths.has(key)) return widths.get(key);
  if (!mc) mc = offscreen(8, 8).ctx;
  const w = pen.width(mc, t, f);
  if (widths.size > 4000) widths.clear();
  widths.set(key, w);
  return w;
}

// 一张纸上的字：句子写在红的里，箱名写在绿的里
function writeText(c, L, oy, row, name) {
  c.textBaseline = 'middle';
  c.textAlign = 'left';
  const lh = L.lh || 1.4;
  L.rows.forEach((r) => {
    const f = `500 ${L.s}px ${L.face}`;
    r.L.forEach((t, i) => row(t.trim(), r.cx - r.w / 2, r.y0 - oy + (i + 0.5) * L.s * lh, f, r));
  });
  if (L.nm) L.nm.hl.forEach((h, k) => {
    c.textAlign = k ? 'right' : 'left';
    h.L.forEach((t, i) => name(t.trim(), k ? L.sr - 18 : L.sl + 18, L.top - oy + L.nm.y + i * L.nm.pitch, L.nm.hf, true));
  });
  c.textAlign = 'left';
  (L.heads || []).forEach((h) => name(h[0], L.sl + 20, h[1] - oy + 11, L.hf));
}

// 两边的箱名把笔画描粗一圈，拼成整张以后的小标题不描
function inkName(c, look, big, t, x, y, f) {
  pen.fill(c, t, x, y, f);
  const fat = big && NAME.fat[look];
  if (!fat) return;
  c.strokeStyle = c.fillStyle;
  c.lineWidth = fat;
  c.lineJoin = 'round';
  pen.stroke(c, t, x, y, f);
}

// box = { x:0, y, w, h }：画布在组件里的位置
function createView({ canvas, box, dpr, look, pal, dice, flat }) {
  let T = tones(look, pal, dice);
  let st = null;
  try {
    st = stage(canvas, { w: box.w, h: box.h, dpr, type: flat ? '2d' : 'webgl' });
  } catch (_) {
    st = null;
  }
  if (!st || (!flat && !st.gl)) return null;
  const { gl } = st;
  let prog = null;
  let plane = null;
  let X = null;
  let near = null;
  let far = null;
  let grain = null;
  let field = null;
  let sheet = null; // { oy, H }
  let fold = false; // 字的贴图分两栏放
  let layer = null; // 拼整张时垫在下面的旧的那张
  const rw = new Float32Array(ROWS * 4);

  function boot() {
    prog = program(gl, VS, source(T.look, fold));
    if (plane) return;
    plane = quad(gl);
    X = tex(gl);
    near = tex(gl);
    far = tex(gl);
    const q = noise();
    const d = new Uint8Array(512 * 512 * 2);
    for (let i = 0; i < 262144; i += 1) {
      d[i * 2] = q.fb[i] * 255;
      d[i * 2 + 1] = q.wn[i] * 255;
    }
    grain = tex(gl, null, { repeat: true });
    grain.set({ w: 512, h: 512, data: d, fmt: gl.LUMINANCE_ALPHA }, 3);
  }
  if (gl) boot();

  function lay(G) {
    const oy = G.L.top - 16;
    const H = Math.ceil(G.L.bot - oy + 34);
    sheet = { oy, H };
    if (!gl) return;
    field = makeField(box.w, H);
    const top = (w, h) => Math.min(dpr || 9, stillScale(w, h));   // 字的贴图几倍；单位还是 D
    const two = top(box.w, H) < 1.6;
    if (two !== fold) {
      fold = two;
      prog.free();
      boot();
    }
    const n = two ? 2 : 1;
    const k = top(box.w * n, H / n);
    const o = offscreen(Math.floor(box.w * k) * n, Math.floor(H * k / n));
    const c = o.ctx;
    c.fillStyle = '#000'; /* ds-ok 贴图通道，不是界面颜色 */
    c.fillRect(0, 0, o.canvas.width, o.canvas.height);
    const wide = o.canvas.width / n;
    for (let i = 0; i < n; i += 1) {
      c.setTransform(wide / box.w, 0, 0, o.canvas.height * n / H, wide * i, -o.canvas.height * i);
      writeText(c, G.L, oy, (t, x, y, f) => {
        c.fillStyle = '#f00'; /* ds-ok 贴图通道：红是句子 */
        pen.fill(c, t, x, y, f);
      }, (t, x, y, f, big) => {
        c.fillStyle = '#0f0'; /* ds-ok 贴图通道：绿是箱名 */
        inkName(c, T.look, big, t, x, y, f);
      });
    }
    X.set(o.canvas, 0);
    o.canvas.width = 1;
    o.canvas.height = 1;
  }

  // 纸在画布里的位置：滚了多少、缩了多少、往左退了多少
  function place(G) {
    const z = G.zoom;
    return { x: (box.w - box.w * z) / 2 - 46 * G.out, y: G.L.top + (sheet.oy - G.L.top - G.scroll) * z - box.y, w: box.w * z, h: sheet.H * z };
  }

  // 纸在屏幕下面还有：底边渐隐多高
  function dim(G) {
    const { L } = G;
    return L.fold ? 26 * clamp((L.top + (L.bot - L.top - G.scroll) * G.zoom - L.fold) / 30) : 0;
  }

  // bare：句子已经交给页面，画布这一格不写。纸本的箱名描粗过，页面描不了，一直留在画布里
  function paint(G, bare) {
    if (G.fresh) {
      G.fresh = false;
      G.dirty = true;
      lay(G);
    }
    if (!gl) {
      flatPaint(G);
      return;
    }
    const { L } = G;
    const { oy, H } = sheet;
    if (G.dirty || G.grow) {
      G.dirty = false;
      G.grow = fillField(G, field, oy, T.look === 'paper');
      near.set({ w: field.gw, h: field.gh, data: field.near }, 1);
      far.set({ w: field.qw, h: field.qh, data: field.far, fmt: gl.LUMINANCE_ALPHA }, 2);
    }
    const p = place(G);
    const k = st.dpr;
    const soft = L.air ? calm(L.gap, L.s, L.lh, T.look) : G.paths && box.w < SMALL ? calm(24, L.s, 1.4, T.look) : null;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (layer) under(G);
    if (G.I <= 0.002) return;
    gl.viewport(Math.round(p.x * k), Math.round((box.h - p.y - p.h) * k), Math.round(p.w * k), Math.round(p.h * k));
    prog.use();
    rw.fill(-9);
    L.rows.forEach((r, i) => {
      if (i >= ROWS) return;
      rw[i * 4] = (r.y0 - 8 - oy) * D;
      rw[i * 4 + 1] = (r.y1 + 8 - oy) * D;
      rw[i * 4 + 2] = r.off * D;
      rw[i * 4 + 3] = r.hot;
    });
    uniforms(gl, prog, {
      X: X.bind(0), D: near.bind(1), Q: far.bind(2), N: grain.bind(3),
      S: [box.w * D, H * D], tp: G.dotR > 0.3 ? [G.dot[0] * D, (G.dot[1] - oy) * D] : [-600, -600],
      R: [L.sl * D, (L.top - oy) * D, (L.sr - L.sl) * D, (L.bot - L.top) * D],
      rw, pl: [G.dl[0] * D, G.dr[0] * D, G.dl[1] * D * (soft ? soft.slip : 1), G.dr[1] * D * (soft ? soft.slip : 1)],
      uJ: soft ? soft.jag : 1, uV: dim(G) * k, uN: L.nm ? NAME.lit : 0,
      T: (G.now - G.t0) % 60, I: G.I, lt: T.lt ? 1 : 0, uF: (G.fy - oy) * D, uE: G.fs / (G.maxLen || 1),
      uW: G.W1, uG: G.gold, uB: G.dotR * D, uP: G.reach * D, uC: G.gap,
      cp: vec(T.cp), ck: vec(T.ck), ca: vec(T.ca), cb: vec(T.cb), ct: vec(T.ct, T.tb),
    });
    uniforms(gl, prog, { uH: bare ? [0, NAME.fat[T.look] ? 1 : 0] : [1, 1] });
    plane.draw();
    gl.disable(gl.BLEND);
  }

  /** 停稳以后交给页面的字，照 writeText() 和着色器里字的颜色。末世的字是刻出来的，留着；纸比屏幕长、在滚的也留着 */
  function words(G) {
    const { L } = G;
    const mid = middle(L.face);
    if (!gl || T.look === 'survival' || mid === null || G.ph !== 'draw' || G.I < 1 || G.swap != null || G.scroll || L.tall || L.fold || L.rows.some((r) => r.hot > 0.01)) return null;
    // 着色器里字最后是什么颜色：相纸是底色的 0.82，灯牌是灰白压暗一截，纸本是墨
    const cp = hex(T.cp);
    const ck = hex(T.ck);
    const lit = T.look === 'stardust' ? [0.82, 0.91] : [0, 0];
    const wall = [0.86, 0.88, 0.9];
    const tone = (name) => {
      if (T.look === 'paper') return T.ck;
      if (T.look === 'stardust') return `rgb(${cp.map((v) => Math.round(v * lit[name] + 6)).join(',')})`;
      const n = name * 0.5;
      return `rgb(${wall.map((v, i) => Math.round(255 * mix(v, ck[i] / 255, n) * 0.92 * (0.72 + mix(0.16, 0.28, n) * 0.9))).join(',')})`;
    };
    // 贴图里的字落在整像素上，纸在画布里也取整过：照着取，才不会差一个像素
    const k = st.dpr;
    const p = place(G);
    const top = box.y + (canvas.height - Math.round((box.h - p.y - p.h) * k) - Math.round(p.h * k)) / k;
    const out = [];
    const say = (t, x, y, f, name) => { const [, w, z, face] = /^(\S+) ([\d.]+)px (.+)$/.exec(f); out.push({ t, x, y: top + Math.round((y - sheet.oy + mid * z) * k) / k, z: Number(z), f: face, w, c: tone(name), a: T.look === 'paper' ? 0.99 : 1 }); };
    const lh = L.lh || 1.4;
    L.rows.forEach((r) => r.L.forEach((t, i) => say(t.trim(), r.cx - r.w / 2 + r.off, r.y0 + (i + 0.5) * L.s * lh, `500 ${L.s}px ${L.face}`, 0)));
    if (L.nm && !NAME.fat[T.look]) L.nm.hl.forEach((h, k) => h.L.forEach((q, i) => { const t = q.trim(); say(t, k ? L.sr - 18 - measure(L.nm.hf, t) : L.sl + 18, L.top + L.nm.y + i * L.nm.pitch, L.nm.hf, 1); }));
    return out;
  }

  // 把现在这一帧存下来。换成新的一张以后它还要垫着淡下去
  function keepLayer(G) {
    paint(G);
    const { width: w, height: h } = canvas;
    if (gl) {
      const t = tex(gl).set({ w, h, data: null }, 0);
      gl.copyTexImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 0, 0, w, h, 0);
      layer = { t, prog: program(gl, VS, LAYER) };
    } else {
      const o = offscreen(w, h);
      o.ctx.drawImage(canvas, 0, 0);
      layer = { c: o.canvas };
    }
  }
  function dropLayer() {
    if (!layer) return;
    if (layer.t) {
      layer.t.free();
      layer.prog.free();
    } else {
      layer.c.width = 1;
      layer.c.height = 1;
    }
    layer = null;
  }
  function under(G) {
    if (G.swap == null) {
      dropLayer();
      return;
    }
    gl.viewport(0, 0, canvas.width, canvas.height);
    layer.prog.use();
    uniforms(gl, layer.prog, { X: layer.t.bind(0), S: [1, 1], I: G.under });
    plane.draw();
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }

  /* ---------- 没有 webgl：纯色的纸，线是一道笔迹，裂开的地方露出底色 ---------- */
  function flatPaint(G) {
    const c = st.ctx;
    const { L } = G;
    const { oy } = sheet;
    const p = place(G);
    const dark = T.look === 'cyber';
    G.dirty = false;
    c.setTransform(st.dpr, 0, 0, st.dpr, 0, 0);
    c.clearRect(0, 0, box.w, box.h);
    if (layer && G.swap == null) dropLayer();
    if (layer) {
      c.globalAlpha = clamp(G.under);
      c.drawImage(layer.c, 0, 0, box.w, box.h);
    }
    c.save();
    c.globalAlpha = clamp(G.I);
    c.translate(p.x, p.y);
    c.scale(G.zoom, G.zoom);
    c.fillStyle = T.cp;
    c.beginPath();
    c.rect(L.sl, L.top - oy, L.sr - L.sl, L.bot - L.top);
    c.fill();
    c.clip();
    const stroke = (P, w, col, end) => {
      c.beginPath();
      let on = false;
      P.forEach((q) => {
        if (q[1] > end) return;
        if (on) c.lineTo(q[0], q[1] - oy);
        else c.moveTo(q[0], q[1] - oy);
        on = true;
      });
      c.lineWidth = w;
      c.lineJoin = 'round';
      c.lineCap = 'round';
      c.strokeStyle = col;
      c.stroke();
    };
    const won = G.ph === 'done' || G.ph === 'final';
    (G.paths || [G.path]).forEach((P) => {
      stroke(P, 5, dark ? T.ca : T.ck, 1e6);
      if (G.fy > L.top) stroke(P, 12, won ? T.C.gold : T.C.bg, G.paths ? 1e6 : G.fy);
    });
    writeText(c, L, oy, (t, x, y, f, r) => {
      c.fillStyle = r.hot > 0.05 ? mixHex(T.ck, T.bad, clamp(r.hot)) : T.ck;
      pen.fill(c, t, x + r.off + Math.sin(G.now * 60) * r.hot * 3, y, f);
    }, (t, x, y, f, big) => {
      c.fillStyle = T.ck;
      inkName(c, T.look, big, t, x, y, f);
    });
    if (G.dotR > 0.5) {
      c.beginPath();
      c.arc(G.dot[0], G.dot[1] - oy, G.dotR, 0, 7);
      c.fillStyle = dark ? T.ca : T.ck;
      c.fill();
    }
    c.restore();
    const low = dim(G);
    if (low > 1) {
      const g = c.createLinearGradient(0, box.h - low, 0, box.h);
      g.addColorStop(0, 'rgba(0,0,0,0)'); /* ds-ok 只用来擦淡，不是颜色 */
      g.addColorStop(1, '#000'); /* ds-ok 同上 */
      c.globalCompositeOperation = 'destination-out';
      c.fillStyle = g;
      c.fillRect(0, box.h - low, box.w, low);
      c.globalCompositeOperation = 'source-over';
    }
  }

  return {
    flat: !gl,
    paint,
    words,
    idle: (now) => st.idle(now),
    move: (now) => st.move(now),
    rest: () => st.rest(),
    layer: keepLayer,
    get tones() { return T; },
    skin(l, p, d) {
      T = tones(l, p, d);
      if (gl) {
        prog.free();
        boot();
      }
    },
    // 停在最后一帧，把成品存成图。读像素要和画在同一刻，所以先画再存
    keep(G) {
      const m = 13;
      const z = G.zoom;
      const x = mix(box.w / 2, G.L.sl - m, z);
      const w = (G.L.sr - G.L.sl + m * 2) * z;
      const y = Math.max(box.y, G.L.top - m * z);
      const h = Math.min(box.y + box.h - y, (G.L.bot - G.L.top + m * 2 + 4) * z);
      st.rest();
      paint(G);
      return { at: { x, y, w, h }, image: shot(st, { x: x - box.x, y: y - box.y, w, h }) };
    },
    free() {
      dropLayer();
      if (gl) {
        [X, near, far, grain].forEach((t) => t.free());
        plane.free();
        prog.free();
      }
      field = null;
      st.free();
    },
  };
}

module.exports = { createView, tones, measure };
