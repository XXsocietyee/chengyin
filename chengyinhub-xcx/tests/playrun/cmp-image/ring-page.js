'use strict';
// ring.test.js 在浏览器里用的那一半：真的手和状态、真的画法，圈上第二张，沿着圈取线芯的亮度，量每一步多久
const { stage } = require('../../../pages/playrun/components/q-kit/stage.js');
const { program } = require('../../../pages/playrun/components/q-kit/gl.js');
const { createModel } = require('../../../pages/playrun/components/q-image/engine/model.js');
const { openGl } = require('../../../pages/playrun/components/q-image/engine/draw.js');
const S = require('../../../pages/playrun/components/q-image/engine/shape.js');
const G = require('../../../pages/playrun/components/q-image/engine/glsl.js');
const W = 390, H = 560, UP = 60;

function table(look, multi) {
  const cv = document.body.appendChild(document.createElement('canvas')), st = stage(cv, { w: W, h: H + UP, dpr: 2, type: 'webgl' }), said = [];
  const m = createModel({ multi, ready() {}, changed() {}, n: 4, look, W, H, y0: 34, y1: 538, up: UP, room: 560, seed: 0, kick() {}, step() {}, answer() {}, settle: (d) => said.push(d), feel() {}, busy() {} });
  let t = 0; const run = (sec) => { for (let i = 0; i < Math.round(sec * 60); i += 1) { t += 1 / 60; m.step(1 / 60, t); } };
  const pen = openGl(st, look, 'default', UP, 0), px = new Uint8Array(4), wait = () => st.gl.readPixels(0, 0, 1, 1, st.gl.RGBA, st.gl.UNSIGNED_BYTE, px);
  run(0.1); m.ready([1, 1, 1, 1]); run(1.5);
  return { m, st, pen, run, wait, free() { pen.free(); st.free(); cv.remove(); } };
}
// 原型的场：一格一个像素。走到哪里按长度算，和产品的 trace 一样
function fine(...rings) {
  const h = H, F = new Uint8Array(W * h * 4), R = 46;
  for (const ring of rings) for (let u = S.along(ring), k = 1; k < ring.length; k += 1) {
    const a = ring[k - 1], b = ring[k], dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy || 1e-6;
    for (let y = Math.max(0, Math.floor(Math.min(a[1], b[1]) - R)); y <= Math.min(h - 1, Math.max(a[1], b[1]) + R); y += 1) for (let x = Math.max(0, Math.floor(Math.min(a[0], b[0]) - R)); x <= Math.min(W - 1, Math.max(a[0], b[0]) + R); x += 1) {
      const t = Math.max(0, Math.min(1, ((x + 0.5 - a[0]) * dx + (y + 0.5 - a[1]) * dy) / L)), v = (1 - (Math.hypot(x + 0.5 - a[0] - dx * t, y + 0.5 - a[1] - dy * t) - (a[2] + (b[2] - a[2]) * t) + 8) / 56) * 255, i = (y * W + x) * 4;
      if (v > F[i]) { F[i] = v; F[i + 1] = (u[k - 1] + (u[k] - u[k - 1]) * t) * 255; }
    }
  }
  return { F, w: W, h };
}
// 沿着圈每 1 像素取一次；lens：只取镜片里那一段。回起伏（减掉前后 12 像素的平均）和平均
function walk(t, Q, lens) {
  const { gl, dpr } = t.st, w = t.st.canvas.width, h = t.st.canvas.height, I = new Uint8Array(w * h * 4), [cx, cy, z] = t.m.g.cam, L = t.m.g.lens, v = []; t.pen.paint(t.m); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, I);
  let left = 0;
  for (let i = 1; i < Q.length; i += 1) {
    const a = Q[i - 1], b = Q[i], len = Math.hypot(b[0] - a[0], b[1] - a[1]) * z * (lens ? 2.5 : 1);
    for (; left < len; left += 1) {
      const x = a[0] + (b[0] - a[0]) * left / len, y = a[1] + (b[1] - a[1]) * left / len; let p = [x * z + cx, y * z + cy];
      if (lens) { if (Math.hypot(x - L.fx, y - L.fy) > 12) continue; p = [L.x + (x - L.fx) * 2.5, L.y + (y - L.fy) * 2.5]; }
      const o = ((h - 1 - Math.floor((p[1] + UP) * dpr)) * w + Math.floor(p[0] * dpr)) * 4; v.push(I[o] * 0.3 + I[o + 1] * 0.59 + I[o + 2] * 0.11);
    }
    left -= len;
  }
  const d = v.map((q, i) => { const c = v.slice(Math.max(0, i - 12), i + 13); return q - c.reduce((s, e) => s + e, 0) / c.length; });
  return { n: v.length, mean: v.reduce((s, e) => s + e, 0) / v.length, wave: Math.sqrt(d.reduce((s, e) => s + e * e, 0) / d.length) };
}
function look(name, web) {
  const t = table(name), { m } = t, Q = () => m.lines().find((l) => l.length > 9), out = {};
  const see = (k, lens) => { if (web) { const f = fine(Q()), g = m.g, keep = [g.F, g.fw, g.fh, g.zw, g.zh]; Object.assign(g, { F: f.F, fw: f.w, fh: f.h, zw: f.w, zh: f.h, dirty: true }); out[k] = walk(t, Q(), lens); [g.F, g.fw, g.fh, g.zw, g.zh] = keep; g.dirty = true; } else out[k] = walk(t, Q(), lens); };
  m.choose(1); see('合上'); const q = Q()[20]; Object.assign(m.g.lens, { r: 62, to: 62, x: 200, y: 280, fx: q[0], fy: q[1] }); see('镜片里', true); m.g.lens.r = 0; m.g.lens.to = 0;
  m.receive({ kind: 'win', pick: 1 }); t.run(1); see('判对'); t.run(3); see('站定'); t.free(); return out;
}
// 接头那条缝（两倍屏的点，左右各 8、上下各 28）画出来的亮度。when：'wait' 等结果、'win' 判对几秒、'wrong' 判错几秒、'gap' 没交上松开口子、'multi' 多选三道圈（看第一道的接头）
function joint(name, web, when, sec) {
  const many = when === 'multi', t = table(name, many), { m } = t, { gl } = t.st, w = t.st.canvas.width, h = t.st.canvas.height, I = new Uint8Array(w * h * 4);
  if (many) [0, 2].forEach((i) => m.choose(i)); m.choose(1); if (many) { m.submit(); m.receive({ kind: 'win', picks: [0, 1, 2] }); } if (when === 'win' || when === 'wrong') m.receive({ kind: when, pick: 1 }); if (when === 'gap') m.receive({ kind: 'off' }); t.run(sec);
  const g = m.g, Q = m.lines().filter((l) => l.length > 9), J = Q[0][0]; if (web) { const f = fine(...Q); Object.assign(g, { F: f.F, fw: f.w, fh: f.h, zw: f.w, zh: f.h, dirty: true }); }
  t.pen.paint(m); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, I);
  const [cx, cy, z] = g.cam, x0 = Math.round((J[0] * z + cx) * 2), y0 = Math.round((J[1] * z + cy + UP) * 2), out = [];
  for (let y = -28; y < 28; y += 1) for (let x = -8; x < 8; x += 1) { const o = ((h - 1 - y0 - y) * w + x0 + x) * 4; out.push(I[o] * 0.3 + I[o + 1] * 0.59 + I[o + 2] * 0.11); }
  t.free(); return { out, ph: g.ph };
}
// 低精度也编得过
const low = (name) => { const cv = document.createElement('canvas'), gl = cv.getContext('webgl'); program(gl, G.VS, G.frag(name), true).free(); return /#extension/.test(G.frag(name)); };
// 每一步多久，毫秒，取中位数。画的那几样画完读一个点，等显卡真画完
function speed(name) {
  const t = table(name), { m } = t, mid = (n, fn) => { const L = []; for (let i = 0; i < n; i += 1) { const a = performance.now(); fn(i); L.push(performance.now() - a); } return +L.sort((a, b) => a - b)[n >> 1].toFixed(2); }, P = S.ring(m.g.R[1], 1, 60, 1), out = {};
  m.down(1, P[0]); m.move(1, P[1]); m.move(1, P[2]); out['一段 seg()'] = mid(35, (i) => m.move(1, P[3 + i])); m.cancel(); t.run(1);
  out['整圈 trace'] = mid(9, () => m.choose(1) || (m.g.ph = 'play')); t.pen.paint(m); t.wait();
  const g = t.st.gl; out['上传底图'] = mid(15, () => { g.activeTexture(g.TEXTURE5); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, m.g.fw, m.g.fh, 0, g.RGBA, g.UNSIGNED_BYTE, m.g.F); t.wait(); });
  m.g.dirty = false; out['画一帧'] = mid(9, () => { t.pen.paint(m); t.wait(); }); t.free(); return out;
}
module.exports = { look, low, speed, joint };
