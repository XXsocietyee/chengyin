'use strict';
/* 纸本进场 · 一块 WebGL 画布的家当。照 finale/in-paper 的 stage() 搬；不碰 wx，画布从外面给。
   贴图一律走 getImageData 再自己乘透明度：小程序里直接传离屏画布、让驱动翻转和预乘，不是每台手机都认。 */
const { D2R } = require('./paper-time.js');
const { VS, FS } = require('./paper-glsl.js');

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = v => { const l = Math.hypot(...v); return v.map(x => x / l); };
/* 灯在左上；影子那张图从灯的方向看过去 */
const LT = unit([-.50, .70, .56]), SM = (() => { const z = LT, x = unit([z[2], 0, -z[0]]), y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]], c = [0, 5.5, 6], hw = 13.5, dp = 34; return [x[0] / hw, y[0] / hw, -z[0] / dp * 2, 0, x[1] / hw, y[1] / hw, -z[1] / dp * 2, 0, x[2] / hw, y[2] / hw, -z[2] / dp * 2, 0, -dot(x, c) / hw, -dot(y, c) / hw, dot(z, c) / dp * 2, 1]; })();

const ROWS = 128;   // 一次读、传这么多行
function bytes(cv, alpha, y = 0, h = cv.height) {
  const w = cv.width, d = cv.getContext('2d').getImageData(0, y, w, h).data, u = new Uint8Array(d.buffer, d.byteOffset, d.byteLength);
  if (alpha) for (let i = 0; i < u.length; i += 4) { const a = u[i + 3]; if (a < 255) { u[i] = u[i] * a / 255 + .5; u[i + 1] = u[i + 1] * a / 255 + .5; u[i + 2] = u[i + 2] * a / 255 + .5; } }
  return u;
}

/* 一张或上下几张画布 → 一整串乘好透明度的数，一条一条读，读一条让一让。票夹算好的这一串直接交给游戏页，那边不用重画、重读 */
async function raw(cvs, alpha, rest) {
  const list = [].concat(cvs), w = list[0].width, h = list.reduce((n, c) => n + c.height, 0), data = new Uint8Array(w * h * 4); let at = 0;
  for (const c of list) for (let y = 0; y < c.height; y += ROWS) { const n = Math.min(ROWS, c.height - y), d = bytes(c, alpha, y, n); data.set(d, at); at += d.length; await rest(); }
  return { data, w, h };
}

function stage(o) {
  const gl = o.gl, W = Math.round(o.w * o.dpr), H = Math.round(o.h * o.dpr), bin = [], keep = (k, x) => { bin.push([k, x]); return x; };
  if (!gl.getExtension('OES_standard_derivatives')) throw new Error('paper: 这台手机的画布不给算边缘');
  const an = gl.getExtension('EXT_texture_filter_anisotropic');
  const sh = (t, s) => { const x = keep('Shader', gl.createShader(t)); gl.shaderSource(x, s); gl.compileShader(x); return x; };
  const program = (v, f) => {
    const pr = keep('Program', gl.createProgram()), a = sh(gl.VERTEX_SHADER, v), b = sh(gl.FRAGMENT_SHADER, f), U = {};
    gl.attachShader(pr, a); gl.attachShader(pr, b); ['aP', 'aV', 'aC'].forEach((n, i) => gl.bindAttribLocation(pr, i, n)); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error('paper: ' + (gl.getShaderInfoLog(a) || gl.getShaderInfoLog(b) || gl.getProgramInfoLog(pr)));
    gl.useProgram(pr); for (let i = 0, n = gl.getProgramParameter(pr, gl.ACTIVE_UNIFORMS); i < n; i++) { const q = gl.getActiveUniform(pr, i).name; U[q] = gl.getUniformLocation(pr, q); }
    return { pr, U };
  };
  /* 一格的数 begin() 先记着，哪份着色器真的要画才传给它 */
  const kinds = {}; let U = {}, at = 0, cur = null;
  const need = (k) => kinds[k] || (kinds[k] = Object.assign(program(VS, FS[k]), { at: -1 }), ['tC', 'tS', 'tF', 'tG'].forEach((n, i) => kinds[k].U[n] && gl.uniform1i(kinds[k].U[n], i)), kinds[k]);
  const send = (n, v) => { const l = cur.U[n]; if (l == null) return; if (typeof v === 'number') gl.uniform1f(l, v); else if (v.length === 16) gl.uniformMatrix4fv(l, false, v); else gl['uniform' + v.length + 'f'](l, ...v); };
  const use = (k) => { cur = need(k); gl.useProgram(cur.pr); if (cur.at !== at) { cur.at = at; for (const n in U) send(n, U[n]); } };
  const mesh = (d, dyn) => { const a = d instanceof Float32Array ? d : new Float32Array(d), b = keep('Buffer', gl.createBuffer()); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, a, dyn ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW); return { b, n: a.length / 12 }; };
  const bind = (u, t) => { gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(gl.TEXTURE_2D, t); };
  const put = (t, cv, alpha, pre) => { if (cv.empty) { bind(0, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, cv.w, cv.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); return; } if (Array.isArray(cv)) { const [a, b] = cv.map(q => bytes(q, alpha)), d = new Uint8Array(a.length + b.length); d.set(a); d.set(b, a.length); bind(0, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, cv[0].width, cv[0].height * 2, 0, gl.RGBA, gl.UNSIGNED_BYTE, d); return; } if (pre) { bind(0, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); return; } bind(0, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, cv.width, cv.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, bytes(cv, alpha)); };
  /* k：mip 要不要逐级缩小图；wrap 'repeat' / 'mirror'；alpha 有没有透明；pre 是图片不是离屏画布，直接传、上传时乘好透明度（星尘、末世就是这么传的） */
  const tex = (cv, k = {}) => {
    const t = keep('Texture', gl.createTexture()); put(t, cv, k.alpha, k.pre); return dress(t, k);
  };
  const dress = (t, k) => { const w = k.wrap === 'mirror' ? gl.MIRRORED_REPEAT : k.wrap ? gl.REPEAT : gl.CLAMP_TO_EDGE; bind(0, t);
    [[gl.TEXTURE_WRAP_S, w], [gl.TEXTURE_WRAP_T, w], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_MIN_FILTER, k.mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR]].forEach(([a, b]) => gl.texParameteri(gl.TEXTURE_2D, a, b));
    if (k.mip) { gl.generateMipmap(gl.TEXTURE_2D); if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 4); } return t;
  };
  /* raw() 那一串分条传上去 */
  const load = async (r, k, rest) => {
    const t = keep('Texture', gl.createTexture()); bind(0, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, r.w, r.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (let y = 0; y < r.h; y += ROWS) { const n = Math.min(ROWS, r.h - y); bind(0, t); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, r.w, n, gl.RGBA, gl.UNSIGNED_BYTE, r.data.subarray(y * r.w * 4, (y + n) * r.w * 4)); await rest(); }
    return dress(t, k);
  };
  const paint = m => { gl.bindBuffer(gl.ARRAY_BUFFER, m.b); for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 48, i * 16); } gl.drawArrays(gl.TRIANGLES, 0, m.n); };
  /* kind：哪份着色器，见 paper-glsl.js 的 FS。不写就是用着的那份（门里那块地自己带着色器） */
  const draw = (m, kind) => { if (kind) use(kind); paint(m); };
  /* 影子图：前半才要，用到才开 */
  let sun = null, turn = 0, seen = null;
  const lamp = z => { if (sun && sun.z === z) return sun; if (sun) { gl.deleteTexture(sun.t); gl.deleteFramebuffer(sun.f); gl.deleteRenderbuffer(sun.r); }
    const t = gl.createTexture(), f = gl.createFramebuffer(), r = gl.createRenderbuffer(); bind(1, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, z, z, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER].forEach(k => gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST)); [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach(k => gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE));
    gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, z, z); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, r); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    turn = 0; seen = null; return sun = { z, t, f, r }; };
  return { gl, need, program, mesh, tex, load, put, bind, draw,
    /* 这一格往后都用这个数 */ set(n, v) { U[n] = v; if (cur && cur.at === at) { gl.useProgram(cur.pr); send(n, v); } Object.values(kinds).forEach((k) => { if (k !== cur) k.at = -1; }); },
    /* 省几档，默认 0 全开。1 影子少取几次；2 再把影子图缩一半、隔一格重画。一样东西都不少画 */ low: 0,
    /* c：镜头 {x, y, z, pt 俯仰, hz 地平线在屏幕哪一行}；q：卡开了多少 */
    begin(c, q, w, h, F, a) { gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(true); at += 1;
      U = { uQ: q, uS: SM, uLt: LT, uE: [c.x, c.y, c.z], uPP: [F / w, F / h], uPt: [Math.cos(-c.pt * D2R), Math.sin(-c.pt * D2R)], uHz: 1 - 2 * c.hz / h, uLit: a.lit, uGl: a.gl, uIn: a.in == null ? 1 : a.in, uA: 1, uN: this.low ? 5 : 16, uSw: a.sw || [0, 0], uRs: [W, H], uFe: a.fe || [0, 0, 0, 0], uFc: a.fc || [0, 0, 0, 0], uSh: 0 }; },
    /* 折角、晃动和上次画影子时差不到影子图的一格，就用上次那张 */
    shadow(ms) { const s = lamp(this.low > 1 ? 1024 : 2048), k = [U.uQ, ...U.uSw, this.low]; if (seen && seen[3] === k[3] && Math.abs(k[0] - seen[0]) < 2e-4 && Math.abs(k[1] - seen[1]) < 6e-4 && Math.abs(k[2] - seen[2]) < 6e-4) return; if (this.low > 1 && seen && turn++ % 2) return; seen = k;
      bind(1, null); gl.bindFramebuffer(gl.FRAMEBUFFER, s.f); gl.viewport(0, 0, s.z, s.z); gl.clearColor(1, 1, 1, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.disable(gl.BLEND); use('dark'); send('uSh', 1); ms.forEach(paint); send('uSh', 0); gl.enable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, null); },
    /* 立起来以后前后叠好几层：先只占一遍前后（往后让一丝，真画的时候自己不挡自己），再上色，每个点只算最前面那一层 */
    first(ms) { gl.colorMask(false, false, false, false); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(0, 2); ms.forEach((m) => draw(m, 'dark')); gl.disable(gl.POLYGON_OFFSET_FILL); gl.colorMask(true, true, true, true); },
    /* 垫在已经画好的后面：被挡住的一个点都不算。垫的这几样自己照先后盖，和关掉前后画出来一样 */
    behind(fn) { gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthRange(1, 1); fn(); gl.depthRange(0, 1); gl.depthFunc(gl.LESS); },
    clear() { bind(1, sun && sun.t); gl.viewport(0, 0, W, H); gl.clearColor(.02, .02, .02, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); },
    /* 把刚画的这一格读成一张 2D 画布 */
    shot(make) { const c = make(W, H), x = c.getContext('2d'), im = x.createImageData(W, H), a = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, a); for (let y = 0; y < H; y++) im.data.set(a.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4); x.putImageData(im, 0, 0); return c; },
    free() { bin.splice(0).forEach(([k, x]) => gl['delete' + k](x)); if (sun) { gl.deleteTexture(sun.t); gl.deleteFramebuffer(sun.f); gl.deleteRenderbuffer(sun.r); sun = null; } } };
}

module.exports = { stage, raw };
