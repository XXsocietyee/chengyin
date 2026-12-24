// 在空白页里跑小程序那一本：一个最小的 require，加一张 WebGL 画布
const cache = {}, ROOT = '/repo/chengyinhub-xcx/pages/playrun/components/run-passport/';
const join = (from, p) => { const a = from.split('/').slice(0, -1); p.split('/').forEach((s) => { if (s === '..') a.pop(); else if (s !== '.') a.push(s); }); return a.join('/'); };
function load(url) {
  if (cache[url]) return cache[url].exports;
  const x = new XMLHttpRequest(); x.open('GET', url, false); x.send(); if (x.status !== 200) throw new Error(url);
  const m = cache[url] = { exports: {} };
  new Function('module', 'exports', 'require', x.responseText + '\n//# sourceURL=' + url)(m, m.exports, (p) => load(join(url, p.endsWith('.js') ? p : p + '.js')));
  return m.exports;
}
const image = (u) => new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = u; });
window.miniBook = async ({ trip, look, photos, W, H, dpr, backdrop, extra }) => {
  await new FontFace('CyHei', 'url(/web/assets/book/heavy.woff2)', { weight: '900' }).load().then((f) => document.fonts.add(f));
  const c = document.createElement('canvas'); c.width = W * dpr; c.height = H * dpr; c.style.cssText = `display:block;width:${W}px;height:${H}px`; document.body.style.margin = 0; document.body.append(c);
  const gl = c.getContext('webgl', { alpha: false, antialias: true, depth: false, preserveDrawingBuffer: true });
  const progs = [], cp = gl.createProgram.bind(gl), dp = gl.deleteProgram.bind(gl); gl.createProgram = () => { const p = cp(); progs.push(p); return p; }; gl.deleteProgram = (p) => { progs.splice(progs.indexOf(p), 1); dp(p); };
  let calls = 0, tris = 0, ups = 0, alive = 0, peak = 0; const de = gl.drawElements.bind(gl); gl.drawElements = (...a) => { calls += 1; tris += a[1] / 3; de(...a); }; const da = gl.drawArrays.bind(gl); gl.drawArrays = (...a) => { calls += 1; tris += a[0] === gl.TRIANGLES ? a[2] / 3 : a[2] - 2; da(...a); };
  const bytes = new Map(), bound = { u: 0, t: {} }, bt = gl.bindTexture.bind(gl), at = gl.activeTexture.bind(gl), ti = gl.texImage2D.bind(gl), dt = gl.deleteTexture.bind(gl), ct = gl.copyTexImage2D.bind(gl);
  const note = (w, h) => { const t = bound.t[bound.u]; alive += w * h * 4 - (bytes.get(t) || 0); bytes.set(t, w * h * 4); peak = Math.max(peak, alive); };
  gl.activeTexture = (u) => { bound.u = u; at(u); }; gl.bindTexture = (k, t) => { bound.t[bound.u] = t; bt(k, t); };
  gl.texImage2D = (...a) => { ups += 1; note(a[3], a[4]); ti(...a); }; gl.copyTexImage2D = (...a) => { note(a[5], a[6]); ct(...a); }; gl.deleteTexture = (t) => { alive -= bytes.get(t) || 0; bytes.delete(t); dt(t); };
  const laps = [], began = performance.now(); let t0 = performance.now(), wide = 0;
  const book = await load(ROOT + look + '.js').open({
    ...extra, ...(backdrop && { backdrop: (g) => { g.clearColor(.2, .5, .4, 1); g.clear(g.COLOR_BUFFER_BIT); } }), gl, trip, photos: (await Promise.all(photos.map(image))).filter(Boolean), sw: W, sh: H, dpr, make: (w, h) => { const q = document.createElement('canvas'); q.width = Math.round(w); q.height = Math.round(h); wide = Math.max(wide, q.width, q.height); return q; },
    rest: () => new Promise((r) => setTimeout(r)).then(() => { t0 = performance.now(); }), lap: (n) => { const t = performance.now(); laps.push([n, +(t - t0).toFixed(1)]); t0 = t; } });
  window.book = book; window.gl = gl;
  const px = new Uint8Array(4); window.miniFrame = (name, t, idle) => { calls = tris = ups = 0; const a = performance.now(); book.scene(name, t, idle); const b = performance.now(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const e = gl.getError(); return { calls, tris, ups, js: b - a, all: performance.now() - a, memory: alive, error: e }; };
  const all = Math.round(performance.now() - began), g = gl; let most = 0; for (const p of progs) for (const q of [p]) { let n = 0; for (let i = 0; i < g.getProgramParameter(q, g.ACTIVE_UNIFORMS); i++) { const u = g.getActiveUniform(q, i); n += u.size * (u.type === g.FLOAT_MAT3 ? 3 : 1); } most = Math.max(most, n); }
  return { all, most, laps, wide, F: book.F, memory: [alive, peak], error: gl.getError(), things: book.things, cues: book.cues };
};
window.miniLoad = (n) => load(ROOT + n + '.js');
// 手翻：任意角度画一帧；放大：单独那一张
window.miniShot = (p) => { window.book.shot(p); window.gl.finish(); return window.gl.getError(); };
window.miniLift = async (id) => { const r = await window.book.lift(id); return r && { url: r.canvas.toDataURL('image/png'), size: [r.canvas.width, r.canvas.height], w: r.w, h: r.h }; };
