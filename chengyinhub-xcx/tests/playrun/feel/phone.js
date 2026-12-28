'use strict';
// 一台假手机：假时钟、假画布，真的外壳和真的题组件。画布上每一笔、着色器收到的每一个数、每次 setData 都记下来，好比两遍差在哪一帧。
const { load } = require('../m5-0/load.js'), { world } = require('../m5-0/wx.js'), M = require('../m5-0/kits.js'), V = require('../v-1/kits.js'), { clone, run, whole, check } = M;
const KITS = Object.assign({}, M.KITS, { table: Object.assign({ key: {} }, V.KITS.table) });
const SH = 'pages/playrun/components/q-shell', FRAME = 16;
const FROM = [{ text: '来问过的人，簿子上都记着', x: 28, y: 430, z: 18, w: 334, h: 34, lh: 34 }];
const tick = () => new Promise((r) => { setImmediate(r); });
const num = (v) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v && typeof v === 'object' && typeof v.length === 'number' && v.length < 200 ? Array.from(v, num).join(',') : typeof v === 'string' ? v : '');
let id = 0;

// 假的 WebGL：都编得过；传进来的名字照着色器里写的认；造了什么、放掉没有，数着
function glOf(P) {
  const src = [], names = []; const KIND = { float: 'FLOAT', vec2: 'FLOAT_VEC2', vec3: 'FLOAT_VEC3', vec4: 'FLOAT_VEC4', mat3: 'FLOAT_MAT3', mat4: 'FLOAT_MAT4' };
  return new Proxy({}, { get: (o, k) => {
    if (k in o) return o[k]; if (typeof k !== 'string' || /^[A-Z0-9_]+$/.test(k)) return k;
    const m = /^(create|delete)(Texture|Program|Buffer|Shader|Framebuffer|Renderbuffer)$/.exec(k);
    if (m) return (x) => { if (m[1] === 'create') { const y = { is: m[2] }; P.gpu.add(y); return y; } P.gpu.delete(x); return undefined; };
    if (k === 'shaderSource') return (_, s) => { src.push(s); s.replace(/uniform\s+(?:highp\s+|mediump\s+|lowp\s+)?(\w+)\s+([^;]+);/g, (_1, t, l) => l.split(',').forEach((n) => { const a = n.trim().replace(/\[.*$/, ''); if (!names.some((q) => q.name === a)) names.push({ name: a, type: KIND[t] || t }); })); };
    if (k === 'getProgramParameter') return (_, n) => (n === 'ACTIVE_UNIFORMS' ? names.length : true); if (k === 'getActiveUniform') return (_, i) => names[i]; if (k === 'getUniformLocation') return (_, n) => String(n);
    if (k === 'getShaderParameter') return () => true; if (k === 'isContextLost') return () => false;
    if (k === 'bufferData' && P.deep) return (_, d) => { if (d && d.length) P.ink('buf' + Array.from(d, (v) => Math.round(v * 100) / 100).join()); };
    if (/^uniform/.test(k)) return (...a) => P.ink(a.map(num).join()); if (k === 'drawArrays') return () => { P.draws += 1; P.ink('画'); };
    return () => ({});
  }, set: (o, k, v) => { o[k] = v; return true; } });
}

/** TRIP：一趟来回多少毫秒，setData 等回调一趟，查节点一趟。真机 16～30，这里是估的 */
function phone(TRIP) {
  let now = 0, no = 0, W = [], seed = 11, log = ''; const add = (ms, fn, kind) => { const x = { at: now + Math.max(0, ms || 0), fn, kind, no: (no += 1) }; W.push(x); return x; }, off = (x) => { W = W.filter((y) => y !== x); };
  const P = { now: () => now, trips: [], first: null, live: new Set(), gpu: new Set(), draws: 0, acts: [], feels: [], done: null, wait: () => W.length, ink(s) { log += s + ';'; }, take() { const s = log; log = ''; return s; } };
  P.go = async (ms) => { const end = now + ms; for (;;) { const x = W.filter((y) => y.at <= end).sort((a, b) => a.at - b.at || a.no - b.no)[0]; if (!x) break; now = x.at; off(x); x.fn(); await tick(); } now = end; };
  const saved = { st: global.setTimeout, ct: global.clearTimeout, dn: Date.now, rnd: Math.random };
  global.setTimeout = (fn, ms) => add(ms, fn, 't'); global.clearTimeout = off; Date.now = () => 1.7e12 + now; Math.random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  P.free = () => { global.setTimeout = saved.st; global.clearTimeout = saved.ct; Date.now = saved.dn; Math.random = saved.rnd; };
  const canvas = (tag) => {
    let w = 300, c = null, gl = null; const mark = (k, a) => { if (tag === '离屏' || (P.deaf && P.deaf.test(tag))) return; if (tag !== '.qs__entry' && /^(fill|stroke|fillText|drawImage|putImageData)$/.test(k)) P.kidInk = true; if (P.first == null && /^(fill|stroke|fillText|clearRect)$/.test(k)) P.first = now; P.ink(k + a.map(num).join()); };
    const px = { getTransform: () => ({ a: 1, d: 1, e: 0, f: 0 }), measureText: (t) => ({ width: String(t).length * 9 }), getImageData: (x, y, W1, H1) => { const d = new Uint8ClampedArray(W1 * H1 * 4); for (let i = 3; i < d.length; i += 4) d[i] = (i >> 5) & 1 ? 255 : 0; return { data: d, width: W1, height: H1 }; }, createImageData: (W1, H1) => ({ data: new Uint8ClampedArray(W1 * H1 * 4), width: W1, height: H1 }), createLinearGradient: () => ({ addColorStop() {} }), createRadialGradient: () => ({ addColorStop() {} }), createPattern: () => ({ setTransform() {} }) };
    const cv = { tag, height: 150, get width() { return w; }, set width(v) { w = v; if (v <= 1) P.live.delete(cv); else P.live.add(cv); }, toDataURL: () => 'data:,', requestAnimationFrame: (fn) => add(FRAME, fn, 'r'), cancelAnimationFrame: off,
      createImage() { const im = { width: 200, height: 200, onload: null }; Object.defineProperty(im, 'src', { set() { add(20, () => im.onload && im.onload(), 'i'); } }); return im; },
      getContext(t) { if (t !== '2d') return (gl = gl || glOf(P)); c = c || new Proxy(Object.assign({ canvas: cv }, px), { get: (o, k) => (k in o ? o[k] : (...a) => { mark(k, a); }), set: (o, k, v) => { o[k] = v; if (/^(globalAlpha|fillStyle|strokeStyle|lineWidth)$/.test(k)) mark(k, [v]); return true; } }); return c; } };
    return cv;
  };
  Object.assign(global.wx, { createOffscreenCanvas: () => canvas('离屏'), canvasToTempFilePath: (o) => add(60, () => o.success && o.success({ tempFilePath: 'wxfile://x.png' }), 'c') });
  P.env = world({ load, before(i) {
    i._qsClock = undefined; const set = i.setData.bind(i), tag = Object.keys(i._d.methods).length; void tag;
    let group = null; const sent = (x, cb) => { P.trips.push(['setData', now, Object.keys(x), cb]); P.ink('setData' + JSON.stringify(x)); };
    i.setData = (x, cb) => { if (group) { Object.assign(group.x, x); group.cb = group.cb || !!cb; } else sent(x, !!cb); set(x); if (cb) add(TRIP, cb, 's'); };
    // 和微信一样：里面几次合成一帧，算一次
    i.groupSetData = (fn) => { if (group) { fn(); return; } const g = group = { x: {}, cb: false }; try { fn(); } finally { group = null; } if (Object.keys(g.x).length) sent(g.x, g.cb); };
  }, measure: (i, sel, t) => (t === 'rect' ? sel === '.qso' ? { left: 0, top: 0, width: 390, height: 844, bottom: 844 } : { left: 0, top: 0, width: 390, height: 60, bottom: 60 } : { node: canvas(sel), width: 390, height: 700 }) });
  const q0 = P.env.query; P.env.query = (i) => { const q = q0(i), ex = q.exec; q.exec = (cb) => { P.trips.push(['query', now]); add(TRIP, () => ex(cb), 'q'); }; return q; };
  P.open = (name, from, look, more) => {
    P.name = name; P.kit = Object.assign(clone(KITS[name].kit), { sessionId: `f${id += 1}` }); P.st = { run: Object.assign(run(), { words: [] }), stop: 3 };
    P.props = () => ({ show: true, look: look || KITS[name].look, pal: 'default', pet: 'peng', run: P.st.run, reduced: false, ...more, data: { kit: P.kit, stop: 3, from: from || [], hintOn: true, checkFail: P.lost || 0 } });
    P.s = P.env.mount(SH, P.props(), { act: (e) => { P.acts.push([now, e.detail]); }, done: (e) => { P.done = e.detail; }, feel: (e) => { P.feels.push([now, e.detail.name]); } }); return P.s;
  };
  P.kid = () => P.s.selectComponent('.qs__kid');
  P.asked = () => P.acts.filter((a) => a[1].type === 'check' || a[1].type === 'kitaction').slice(-1)[0];
  /** 服务器回来：照刚才交的判 */
  P.judge = () => {
    const a = P.asked()[1]; if (a.type === 'check') P.st = check(P.st, a.payload.payload, KITS[P.name].answer); else if (P.name === 'table') P.kit = V.judge('table', P.kit, a.payload.detail, null); else P.kit = whole(P.name, P.kit, a.payload.detail || a.payload, KITS[P.name].answer);
    const j = P.st.run.judges[3]; if (j && j.result === 'wrong' && j.text == null) j.text = KITS[P.name].no; P.s.setProps(P.props());
  };
  const touch = (p) => ({ identifier: 1, clientX: p[0], clientY: p[1], pageX: p[0], pageY: p[1] }), ev = (p, up) => ({ touches: up ? [] : [touch(p)], changedTouches: [touch(p)], currentTarget: { dataset: P.hit || {} } });
  P.down = (p, hit) => { P.hit = hit || null; P.kid()[hit ? 'onTileDown' : 'onDown'](ev(p)); P.s.onTouch(ev(p)); }; P.move = (p) => P.kid()[P.hit ? 'onTileMove' : P.name === 'order' ? 'onDrag' : 'onMove'](ev(p)); P.up = (p) => P.kid()[P.hit ? 'onTileUp' : 'onUp'](ev(p, true));
  /** 读屏按钮：[名字, 正中, data] */
  P.keys = () => P.env.find(P.kid(), (n) => n.at['aria-label'] && n.on && n.on.tap).map(({ n }) => { const g = (k) => { const m = new RegExp(`(?:^|;)\\s*${k}:\\s*(-?[\\d.]+)px`).exec(n.at.style || ''); return m ? Number(m[1]) : 0; }; return { name: n.at['aria-label'], x: g('left') + g('width') / 2, y: g('top') + g('height') / 2, w: g('width'), h: g('height'), data: n.data, n }; });
  P.tap = (i) => { const k = P.keys()[i]; P.env.tap(P.kid(), (n) => n === k.n); };
  return P;
}
/** 开好一道题，等到能动 */
async function ready(name, look, trip, more) { const P = phone(trip || 16); P.open(name, null, look, more); for (let i = 0; i < 80 && !P.s.data.kind; i += 1) await P.go(50); await P.go(3600); return P; }
module.exports = { phone, ready, FROM, FRAME, KITS };
