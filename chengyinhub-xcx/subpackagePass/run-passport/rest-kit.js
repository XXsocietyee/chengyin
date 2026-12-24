// 停着时单画桌面用的几样小工具，三本共用（city-rest、paper-rest、survival-rest）。不碰 wx
const FLAT = 'attribute vec2 a;varying vec2 v;void main(){v=a*.5+.5;gl_Position=vec4(a,0.,1.);}';
const COPY = 'precision highp float;varying vec2 v;uniform sampler2D uT;void main(){gl_FragColor=texture2D(uT,v);}';

/* 贴图位：uT 0 桌面，uG 7 自己的小图，uH 6 衣服，uI 1 多出来的一张 */
function kit(g) {
  const progs = [], made = [], buf = g.createBuffer(), f = g.createFramebuffer(), bind = (i, t) => { g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, t); }, size = [g.canvas.width, g.canvas.height];
  g.bindBuffer(g.ARRAY_BUFFER, buf); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW);
  const make = (vs, fs) => {
    const p = g.createProgram(), u = {}; let why = ''; [[g.VERTEX_SHADER, vs], [g.FRAGMENT_SHADER, fs]].forEach(([type, src]) => { const s = g.createShader(type); g.shaderSource(s, src); g.compileShader(s); g.attachShader(p, s); if (!g.getShaderParameter(s, g.COMPILE_STATUS)) why += g.getShaderInfoLog(s); g.deleteShader(s); });
    g.bindAttribLocation(p, 0, 'a'); g.linkProgram(p); if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error(`passport rest: ${g.getProgramInfoLog(p)} ${why}`);
    g.useProgram(p); progs.push(p); for (let i = 0, n = g.getProgramParameter(p, g.ACTIVE_UNIFORMS); i < n; i += 1) { const { name } = g.getActiveUniform(p, i); u[name] = g.getUniformLocation(p, name); } [['uT', 0], ['uG', 7], ['uH', 6], ['uI', 1]].forEach(([n, i]) => { if (u[n]) g.uniform1i(u[n], i); }); return { p, u };
  };
  // 写数：v 是一个数或者几个数
  const set = ({ p, u }, o) => { g.useProgram(p); Object.keys(o).forEach((n) => { if (!u[n]) return; const v = [].concat(o[n]); g[`uniform${v.length}f`](u[n], ...v); }); };
  const run = (q, o) => { set(q, o); g.bindBuffer(g.ARRAY_BUFFER, buf); g.enableVertexAttribArray(0); g.disableVertexAttribArray(1); g.disableVertexAttribArray(2); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0); g.drawArrays(g.TRIANGLES, 0, 3); };
  const box = (w, h, how = g.LINEAR) => { const t = g.createTexture(); bind(7, t); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, w, h, 0, g.RGBA, g.UNSIGNED_BYTE, null); [[g.TEXTURE_MIN_FILTER, how], [g.TEXTURE_MAG_FILTER, how], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]].forEach(([k, v]) => g.texParameteri(g.TEXTURE_2D, k, v)); made.push(t); return t; };
  // 换一块画，画完回到屏上；叫完混合是关着的
  const aside = (t, w, h, go) => { g.disable(g.BLEND); g.disable(g.CULL_FACE); g.disable(g.DEPTH_TEST); bind(7, null); g.bindFramebuffer(g.FRAMEBUFFER, f); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, t, 0); g.viewport(0, 0, w, h); try { go([w, h]); } finally { g.colorMask(true, true, true, true); g.bindFramebuffer(g.FRAMEBUFFER, null); g.viewport(0, 0, ...size); } };
  // 石板、绒布那张的透明层没人用：烘一样不动的东西进去，省一张图、少取一次
  const tuck = (desk, fs, o) => { const t = box(...size), q = make(FLAT, fs), c = make(FLAT, COPY); aside(t, ...size, () => { bind(0, desk); run(q, o); }); aside(desk, ...size, () => { bind(0, t); g.colorMask(false, false, false, true); run(c, {}); }); g.deleteTexture(t); made.splice(made.indexOf(t), 1); };
  return { size, bind, make, set, run, box, aside, tuck, off() { made.splice(0).forEach((t) => g.deleteTexture(t)); progs.splice(0).forEach((p) => g.deleteProgram(p)); g.deleteFramebuffer(f); g.deleteBuffer(buf); } };
}

module.exports = { kit, FLAT };
