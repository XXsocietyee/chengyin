'use strict';
// 点题到第一帧：真的外壳加真的连线，数等了几趟；开关 30 次，画布、定时器、帧都要归零。node --test …/feel/open.test.js ；SAY=1 打出数
const test = require('node:test'), assert = require('node:assert');
const { load } = require('../m5-0/load.js'), { world } = require('../m5-0/wx.js'), { KITS, clone, run } = require('../m5-0/kits.js');
const SH = 'pages/playrun/components/q-shell', say = (...a) => { if (process.env.SAY) console.log(...a); };
const FROM = [{ text: '来问过的人，簿子上都记着', x: 28, y: 430, z: 18, w: 334, h: 34, lh: 34 }];
let id = 0; const tick = () => new Promise((r) => { setImmediate(r); });

// 假的 WebGL：都编得过；造了几张贴图、几段着色器、几块缓冲，放掉没有，数着
const glOf = (P) => new Proxy({}, { get: (o, k) => {
  if (typeof k !== 'string' || /^[A-Z0-9_]+$/.test(k)) return k; const m = /^(create|delete)(Texture|Program|Buffer|Shader)$/.exec(k);
  if (m) return (x) => { if (m[1] === 'create') { const y = { is: m[2] }; P.gpu.add(y); return y; } P.gpu.delete(x); return undefined; };
  if (k === 'getProgramParameter') return (_, n) => (n === 'ACTIVE_UNIFORMS' ? 0 : true); if (k === 'getShaderParameter') return () => true; if (k === 'drawArrays') return () => { P.draws += 1; }; return () => ({});
} });

// 每一趟来回按 TRIP 毫秒算：setData 等回调一趟，查节点一趟。真机 16～30，这里是估的
function phone(TRIP) {
  let now = 0, no = 0, W = []; const add = (ms, fn, kind) => { const x = { at: now + ms, fn, kind, no: (no += 1) }; W.push(x); return x; }, off = (x) => { W = W.filter((y) => y !== x); };
  const P = { now: () => now, trips: [], first: null, live: new Set(), gpu: new Set(), draws: 0, wait: () => W.length, async go(ms) { const end = now + ms; for (;;) { const x = W.filter((y) => y.at <= end).sort((a, b) => a.at - b.at || a.no - b.no)[0]; if (!x) break; now = x.at; off(x); x.fn(); await tick(); } now = end; } };
  const saved = { st: global.setTimeout, ct: global.clearTimeout, dn: Date.now }; global.setTimeout = (fn, ms) => add(ms || 0, fn, 't'); global.clearTimeout = off; Date.now = () => 1.7e12 + now; P.free = () => { global.setTimeout = saved.st; global.clearTimeout = saved.ct; Date.now = saved.dn; };
  const ctx = (cv) => new Proxy({ measureText: (t) => ({ width: String(t).length * 9 }), getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) }, { get: (o, k) => (k in o ? o[k] : k === 'canvas' ? cv : () => {}), set: (o, k, v) => { o[k] = v; return true; } });
  const canvas = (tag) => { let w = 300, c = null; const cv = { tag, height: 150, get width() { return w; }, set width(v) { w = v; if (v <= 1) P.live.delete(cv); else P.live.add(cv); }, createImage: () => ({}), getContext(t) { if (t !== '2d') return (cv.gl = cv.gl || glOf(P)); c = c || ctx(cv); return new Proxy(c, { get: (o, k) => { if (/^(fill|stroke|fillText|clearRect)$/.test(k) && P.first == null && tag !== '离屏') P.first = now; return o[k]; }, set: (o, k, v) => { o[k] = v; return true; } }); }, requestAnimationFrame: (fn) => add(16, fn, 'r'), cancelAnimationFrame: off }; return cv; };
  Object.assign(global.wx, { createOffscreenCanvas: () => canvas('离屏'), canvasToTempFilePath() {} });
  const nodes = {}; P.env = world({ load, before(i) {
    i._qsClock = undefined; const set = i.setData.bind(i); i.setData = (x, cb) => { P.trips.push(['setData', now, Object.keys(x), !!cb]); set(x); if (cb) add(TRIP, cb, 's'); };
  }, measure: (i, sel, t) => (t === 'rect' ? { left: 0, top: 0, width: 334, height: 60, bottom: 60 } : { node: nodes[sel] = canvas(sel), width: 390, height: 700 }) });
  const q0 = P.env.query; P.env.query = (i) => { const q = q0(i), ex = q.exec; q.exec = (cb) => { P.trips.push(['query', now]); add(TRIP, () => ex(cb), 'q'); }; return q; };
  P.open = (name, from, look) => { const kit = Object.assign(clone(KITS[name].kit), { sessionId: `f${id += 1}` }); return P.env.mount(SH, { show: true, look: look || KITS[name].look, pal: 'default', pet: 'peng', run: Object.assign(run(), { stat: { hp: 5 } }), reduced: false, data: { kit, stop: 3, from } }, { act() {}, done() {}, feel() {} }); };
  return P;
}
module.exports = { phone, FROM };

test('点题到进场第一帧：一次 setData、一次查节点，按一趟 30 毫秒算在 150 毫秒内', async () => {
  const P = phone(30); try { P.open('match', FROM); const sets = P.trips.filter((x) => x[0] === 'setData' && x[1] === 0).length; await P.go(400); say(`match：开题那一刻 setData ${sets} 次，第一帧 ${P.first} 毫秒（一趟按 30 估）`); assert.strictEqual(sets, 1); assert.ok(P.first != null && P.first <= 66, String(P.first)); } finally { P.free(); }
});
test('进场演完到题画出来', async () => {
  const P = phone(30); try { const s = P.open('match', FROM); let at = 0; for (let i = 0; i < 250 && !(s.selectComponent('.qs__kid') && s.selectComponent('.qs__kid').r); i += 1) { await P.go(10); if (!at && s.data.kind) at = P.now(); } say(`match：题该出来 ${at}，题画好 ${P.now()}，中间 ${P.now() - at} 毫秒`); assert.ok(at && P.now() - at <= 130, `${P.now() - at}`); } finally { P.free(); }
});
test('开关 30 次：画布、定时器、帧都归零', async () => {
  const P = phone(16); try { const n = []; for (let i = 0; i < 30; i += 1) { const s = P.open('match', FROM); await P.go(300 + i * 90); s.detach(); await P.go(40); n.push([P.live.size, P.gpu.size, P.wait()]); } say('match：每次关掉以后剩下 [画布, 贴图和着色器, 等着的]', JSON.stringify(n.slice(-3)), [...P.live].map((c) => c.tag).join()); assert.deepStrictEqual(n[29], [0, 0, 0]); } finally { P.free(); }
});
