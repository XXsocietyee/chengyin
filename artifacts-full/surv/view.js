// 页面这一头：最小的 require，加一张 WebGL 画布，数显存、贴图、每一步多久。照 artifacts-passport/a/mini.js 改的
const cache = {}, ROOT = '/repo/chengyinhub-xcx/', BOOKDIR = ROOT + 'pages/playrun/components/run-passport/';
const join = (from, p) => { const a = from.split('/').slice(0, -1); p.split('/').forEach((s) => { if (s === '..') a.pop(); else if (s !== '.') a.push(s); }); return a.join('/'); };
function load(url) { if (cache[url]) return cache[url].exports; const x = new XMLHttpRequest(); x.open('GET', url, false); x.send(); if (x.status !== 200) throw new Error(url); const m = cache[url] = { exports: {} }; new Function('module', 'exports', 'require', x.responseText + '\n//# sourceURL=' + url)(m, m.exports, (p) => load(join(url, p.endsWith('.js') ? p : p + '.js'))); return m.exports; }
const image = (u) => new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = u; });
// swap：把样例里的图换成网页那版的样例图（只在出图时）
window.openBook = async ({ look = 'survival', who, W, H, dpr, still, swap = {}, more }) => {
  if (!window.font) window.font = await new FontFace('CyHei', 'url(/web/assets/book/heavy.woff2)', { weight: '900' }).load().then((f) => document.fonts.add(f)); document.querySelectorAll('canvas').forEach((c) => c.remove());
  const c = document.createElement('canvas'); c.width = W * dpr; c.height = H * dpr; c.style.cssText = `display:block;width:${W}px;height:${H}px`; document.body.style.margin = 0; document.body.append(c);
  const gl = c.getContext('webgl', { alpha: false, antialias: true, depth: false, preserveDrawingBuffer: true }), size = new Map(), at = { u: 0, t: {} }, mem = { now: 0, peak: 0 };
  const hook = (n, f) => { const o = gl[n].bind(gl); gl[n] = (...a) => { f(...a); return o(...a); }; }, note = (w, h) => { const t = at.t[at.u]; mem.now += w * h * 4 - (size.get(t) || 0); size.set(t, w * h * 4); mem.peak = Math.max(mem.peak, mem.now); };
  hook('activeTexture', (u) => { at.u = u; }); hook('bindTexture', (k, t) => { at.t[at.u] = t; }); hook('texImage2D', (...a) => note(a[3], a[4])); hook('copyTexImage2D', (...a) => note(a[5], a[6])); hook('deleteTexture', (t) => { mem.now -= size.get(t) || 0; size.delete(t); });
  const S = load(ROOT + 'tests/playrun/passport-samples.js'), pics = new Map(); for (const u of [...S.PICS, S.SITE, S.CHAPTER, S.COVER]) pics.set(u, await image(swap[u] || ROOT + u.slice(1)));
  const bare = who.endsWith("无图"), one = who.endsWith("单张"), name = bare || one ? who.slice(0, -2) : who, data = { ...S.open(name, (u) => (bare ? null : pics.get(u) || null)), ...more }; if (one) { data.photos.length = 1; data.trip.photos.length = 1; } const laps = [], by = {}, slices = []; let t0 = performance.now(), s0 = t0; const began = t0;
  const o = { gl, ...data, sw: W, sh: H, dpr, still, make: (w, h) => { const q = document.createElement('canvas'); q.width = Math.round(w); q.height = Math.round(h); return q; }, rest: () => { const n = performance.now(); slices.push(n - s0); by.wait = (by.wait || 0) + n - s0; return new Promise((r) => setTimeout(r)).then(() => { t0 = s0 = performance.now(); }); }, lap: (n) => { by[n] = (by[n] || 0) + (by.wait || 0) + performance.now() - s0; by.wait = 0; s0 = performance.now(); const t = performance.now(); laps.push([n, Math.round(t - t0)]); t0 = t; } };
  const book = await load(BOOKDIR + look + '.js').open(o); window.book = book; window.gl = gl; window.mem = mem; window.slices = slices; window.mark = () => { s0 = performance.now(); slices.length = 0; };
  return { all: Math.round(performance.now() - began), worst: Math.round(Math.max(...slices)), laps, sheets: book.sheets, rests: slices.length, by: Object.fromEntries(Object.entries(by).map(([k, v]) => [k, Math.round(v)])), mem: { ...mem }, tex: size.size, error: gl.getError(), things: book.things };
};
const TOP = 172.4;
window.spread = (n) => { book.shot({ a: 7, low: n, cast: [0, 1, 0], shade: [0, 1, 0], leaves: n ? [{ i: n - 1, t: TOP, k: 0, tw: 0, rest: true }] : [] }); gl.finish(); return gl.getError(); };
window.turning = (i, t, k = .7) => { const leaves = i ? [{ i: i - 1, t: TOP, k: 0, tw: 0, rest: true }] : [], h = book.Z.H; leaves.push({ i, t, k: k / h, tw: .2 }); book.shot({ a: 7, low: i + 1, cast: [90, 45, .4], shade: [120, 40, .3], leaves }); gl.finish(); return gl.getError(); };
window.frame = (n, t) => { book.scene(n, t); gl.finish(); return gl.getError(); };
window.fill = async (i) => { mark(); const t = performance.now(); await book.load(i); slices.push(0); return { ms: Math.round(performance.now() - t), worst: Math.round(Math.max(...slices)) }; };
