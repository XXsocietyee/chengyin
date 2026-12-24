/* 原生 WebGL1 的几个小工具：编程序、放顶点、画一层。只认 gl，不认场景，也不认 wx。
   这些层一律不开深度：先后靠层的 z，所以不依赖骰子组用的近远裁面。
   画布是透明的，盖在地面和宠物上面。每个着色器都保证 颜色 ≤ 不透明度，浏览器和微信往下叠的时候才不会算错。 */
const { ask: begin, smooth } = require('../../../core/gl.js');
function program(gl, vs, fs) { return ask(gl, vs, fs)(); }
/* 先交给驱动编，过几帧再叫给回的那个函数拿 */
function ask(gl, vs, fs) { const get = begin(gl, vs, fs, 'run-win shader: ', 'run-win program: '), take = () => read(gl, get()); take.drop = get.drop; return take; }
function read(gl, p) {
  const uni = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0;
  for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i), k = a.name.replace('[0]', ''); uni[k] = { at: gl.getUniformLocation(p, a.name), type: a.type, many: a.size > 1 }; }
  return { p, uni, att: {}, free() { gl.deleteProgram(p); } };
}
/* attrs: {名字: [几个一组, 数组]}；index 可以没有 */
function mesh(gl, attrs, index) {
  const b = {}; let n = 0;
  Object.keys(attrs).forEach(k => { const q = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, q); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(attrs[k][1]), gl.STATIC_DRAW); b[k] = [attrs[k][0], q]; n = attrs[k][1].length / attrs[k][0]; });
  gl.bindBuffer(gl.ARRAY_BUFFER, null); let ib = null;
  if (index) { ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(index), gl.STATIC_DRAW); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, null); n = index.length; }
  return { b, ib, n, free() { Object.keys(b).forEach(k => gl.deleteBuffer(b[k][1])); if (ib) gl.deleteBuffer(ib); } };
}
function put(gl, u, v) {
  if (v == null) return;
  if (u.type === gl.FLOAT) gl.uniform1f(u.at, v); else if (u.type === gl.FLOAT_VEC2) gl.uniform2fv(u.at, v); else if (u.type === gl.FLOAT_VEC3) gl.uniform3fv(u.at, v);
  else if (u.type === gl.SAMPLER_2D) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, v); gl.uniform1i(u.at, 0); }
  else if (u.type === gl.FLOAT_VEC4) gl.uniform4fv(u.at, v); else if (u.type === gl.FLOAT_MAT4) gl.uniformMatrix4fv(u.at, false, v); else gl.uniform1i(u.at, v);
}
/* 一张灰度图，宽高都是 2 的几次方 */
function gray(gl, n, m, data, full) {
  const F = full ? gl.RGBA : gl.LUMINANCE;
  const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, F, n, m, 0, F, gl.UNSIGNED_BYTE, data);
  smooth(gl); return { t, free() { gl.deleteTexture(t); } };
}
/* 换掉里面的数，大小不变。full：四个数一格的那种 */
function regray(gl, m, n, data, full) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, m.t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, n, n, full ? gl.RGBA : gl.LUMINANCE, gl.UNSIGNED_BYTE, data); }
/* add：只往上加光（空气、尘）；不写就是盖上去（暗、地、天）。画完把状态还回去 */
function draw(gl, pr, ms, vals, o) {
  o = o || {}; gl.useProgram(pr.p); gl.disable(gl.DEPTH_TEST); gl.depthMask(false); gl.disable(gl.CULL_FACE); gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD);
  if (o.add) gl.blendFunc(gl.ONE, gl.ONE); else gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  for (const k in pr.uni) put(gl, pr.uni[k], vals[k]);
  const on = []; for (const k in ms.b) { if (pr.att[k] == null) pr.att[k] = gl.getAttribLocation(pr.p, k); const at = pr.att[k]; if (at < 0) continue; gl.bindBuffer(gl.ARRAY_BUFFER, ms.b[k][1]); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, ms.b[k][0], gl.FLOAT, false, 0, 0); on.push(at); }
  if (ms.ib) { gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ms.ib); gl.drawElements(gl.TRIANGLES, ms.n, gl.UNSIGNED_SHORT, 0); } else gl.drawArrays(o.points ? gl.POINTS : gl.TRIANGLES, 0, o.count == null ? ms.n : o.count);
  on.forEach(a => gl.disableVertexAttribArray(a)); gl.bindBuffer(gl.ARRAY_BUFFER, null); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, null); gl.useProgram(null);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(true); gl.enable(gl.DEPTH_TEST);
}
/* 一块小画布：整屏的光都是软的，先画小一号，再放大贴上去，要算的点少四倍。on 换到它上面画，off(port) 回大画布。显卡不给就是 null，照旧直接画 */
function pane(gl) {
  if (!gl.createFramebuffer) return null; const f = gl.createFramebuffer(), t = gl.createTexture(); let w = 0, h = 0, bad = false;
  const fit = (a, b) => { if (a === w && b === h) return; w = a; h = b; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); smooth(gl); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); bad = gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE; };
  const off = port => { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, port[0], port[1]); };
  return { t, off, on(a, b, port) { gl.bindTexture(gl.TEXTURE_2D, null); gl.bindFramebuffer(gl.FRAMEBUFFER, f); fit(a, b); if (bad) { off(port); return false; } gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); return true; }, free() { gl.deleteFramebuffer(f); gl.deleteTexture(t); } };
}
/* 世界坐标 → 屏幕。和 view.proj 是同一条式子写成矩阵：镜头在 (dx, 9.6, -dz)，朝 -z 看，地平线在 hz */
const EYE = 9.6;
function matrix(v, out) {
  const m = out || new Float32Array(16), fx = 2 * v.f / v.W, fy = 2 * v.f / v.H, c = 1 - 2 * v.hz / v.H, n = .5, f = 900, a = (f + n) / (f - n), b = -2 * f * n / (f - n), dx = v.dx || 0, dz = v.dz || 0;
  /* 离镜头 D = -z - dz */
  m[0] = fx; m[1] = 0; m[2] = 0; m[3] = 0; m[4] = 0; m[5] = fy; m[6] = 0; m[7] = 0; m[8] = 0; m[9] = -c; m[10] = -a; m[11] = -1;
  m[12] = -fx * dx; m[13] = -fy * EYE - c * dz; m[14] = -a * dz + b; m[15] = -dz; return m;
}
const rgb = c => Array.isArray(c) ? c : [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255);
const hex = c => '#' + c.map(v => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0')).join('');
module.exports = { EYE, program, ask, mesh, gray, regray, draw, pane, matrix, rgb, hex };
