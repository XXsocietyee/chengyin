/* 末世进场共用的几样：曲线、着色器、贴图。造出来的都记在 G.trash 里，离开时一次收掉 */
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), mix = (a, b, u) => a + (b - a) * u, IO = u => u * u * (3 - 2 * u);
const E = {lin: u => u, in2: u => u * u, out2: u => 1 - (1 - u) * (1 - u), out3: u => 1 - Math.pow(1 - u, 3), io: u => u < .5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2};
const sg = (t, a, b, e) => (e || E.lin)(clamp((t - a) / Math.max(1e-6, b - a), 0, 1));
const P = 1000;   // 纸离眼睛多远，页面像素
function rng(seed) { let a = seed >>> 0 || 1; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

function prog(G, vs, fs, at, name) {
  const {gl} = G, p = gl.createProgram(), sh = [];
  for (const [t, s] of [[gl.VERTEX_SHADER, 'precision highp float;' + vs], [gl.FRAGMENT_SHADER, fs]]) { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); gl.attachShader(p, x); sh.push(x); }
  at.forEach((a, i) => gl.bindAttribLocation(p, i, a)); gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { const m = sh.map(x => gl.getShaderInfoLog(x)).join(' ') + gl.getProgramInfoLog(p); sh.forEach(x => gl.deleteShader(x)); gl.deleteProgram(p); throw new Error('末世进场 ' + name + '：' + m); }
  sh.forEach(x => gl.deleteShader(x)); G.trash.push(() => gl.deleteProgram(p));
  p.u = {}; for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i-- > 0;) { const a = gl.getActiveUniform(p, i).name; p.u[a.replace('[0]', '')] = gl.getUniformLocation(p, a); }
  return p;
}
function buffer(G, kind, data) { const {gl} = G, b = gl.createBuffer(); gl.bindBuffer(kind, b); gl.bufferData(kind, data, gl.STATIC_DRAW); G.trash.push(() => gl.deleteBuffer(b)); return b; }
/* src：画布、图片、256 见方的一串数，或 {w, h} 空的一张。放在第 u 个贴图位上就不再挪 */
function tex(G, u, src, {rep, pre, mip} = {}) {
  const {gl} = G, t = gl.createTexture(), T = gl.TEXTURE_2D; gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(T, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !!pre); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  let w = src.width, h = src.height;
  if (src.length) { w = h = 256; gl.texImage2D(T, 0, gl.RGBA, 256, 256, 0, gl.RGBA, gl.UNSIGNED_BYTE, src); } else if (src.w) { w = src.w; h = src.h; gl.texImage2D(T, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, src.data || null); } else gl.texImage2D(T, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
  const k = rep ? gl.REPEAT : gl.CLAMP_TO_EDGE; gl.texParameteri(T, gl.TEXTURE_WRAP_S, k); gl.texParameteri(T, gl.TEXTURE_WRAP_T, k); gl.texParameteri(T, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(T, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
  if (mip) { gl.generateMipmap(T); const an = gl.getExtension('EXT_texture_filter_anisotropic'); if (an) gl.texParameterf(T, an.TEXTURE_MAX_ANISOTROPY_EXT, 4); }
  const n = w * h * 4 * (mip ? 4 / 3 : 1); G.bytes += n; G.trash.push(() => gl.deleteTexture(t)); return t;
}
/* 往一张贴图里画：fn 画完就回到屏幕。deep 要前后 */
function into(G, t, w, h, deep, fn) {
  const {gl} = G, f = gl.createFramebuffer(); let d = null; gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
  if (deep) { d = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d); }
  try { if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('末世进场：画不进贴图'); gl.viewport(0, 0, w, h); return fn(); } finally { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(f); if (d) gl.deleteRenderbuffer(d); }
}
/* 满屏一块，aP 是 -1 到 1 */
function quad(G) { const {gl} = G; gl.bindBuffer(gl.ARRAY_BUFFER, G.fq || (G.fq = buffer(G, gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1])))); [1, 2, 3].forEach(i => gl.disableVertexAttribArray(i)); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
/* 阿蓬那张大图一次传上去，换一格就在显卡里抄一格，不用再画到二维画布上、读回来、传上去。at 是那一格在 n 见方里的 [左, 上, 宽, 高]，从左上角算；画出来头朝上还是朝下和直接传画布一样 */
function sheets(G, img, q, n, at) {
  const {gl} = G, m = gl.getParameter(gl.MAX_TEXTURE_SIZE); if (!(img && img.width <= m && img.height <= m && q.w > 0 && img.height >= q.h * Math.ceil(q.frames / q.cols) - 1)) return null;
  const one = {gl, trash: G.trash, bytes: 0}, t = tex(one, 15, img, {pre: 1}), W = img.width, H = img.height, p = prog(G, 'attribute vec2 aP;varying vec2 vU;uniform vec4 uC;void main(){vU=mix(uC.xy,uC.zw,aP*.5+.5);gl_Position=vec4(aP,0.,1.);}', 'precision highp float;varying vec2 vU;uniform sampler2D uS;void main(){gl_FragColor=texture2D(uS,vU);}', ['aP'], '阿蓬');
  return (to, f) => {
    const x = f % q.cols * q.w, y = (f / q.cols | 0) * q.h; gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D, t);
    if (G.cut) gl.disable(gl.SCISSOR_TEST); into(G, to, n, n, false, () => { gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.clear(gl.COLOR_BUFFER_BIT); gl.viewport(...at.map(Math.round)); gl.useProgram(p); gl.uniform1i(p.u.uS, 15); gl.uniform4f(p.u.uC, (x + .5) / W, (y + .5) / H, (x + q.w - .5) / W, (y + q.h - .5) / H); quad(G); });
    /* 画路的时候这几样都是开着的，放回去 */ if (G.cut) gl.enable(gl.SCISSOR_TEST); gl.enable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
  };
}
module.exports = {sheets, clamp, mix, IO, E, sg, P, rng, prog, buffer, tex, into, quad};
