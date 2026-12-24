'use strict';
// 结局后的路线图：先后、跳过、点两下、返回、切后台，站点摆得下，画面只由时间定
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const X = path.resolve(__dirname, '../..'), D = path.join(X, 'pages/playkit/components/run-map');
const way = require(D + '/way.js'), { open, EXIT } = require(D + '/film.js');
const flow = require(X + '/pages/playrun/components/run-stage/engine/flow.js');
const { trail } = require(X + '/pages/playrun/components/run-passport/model.js');
const { AFTER, methods } = require(X + '/pages/play/utils/play-order.js');

/* ---------- 先后 ---------- */
const run = { enabled: true, phase: 'DONE', stateVersion: 9, sessionId: 's', pet: 'peng', card: { serial: 'A', completedAt: '2026-12-24 10:00' }, start: { final: true }, mid: null, end: { final: true }, zero: [], echo: [], road: { over: true, now: 0 }, answers: [], deeds: [], items: [], ending: { lines: ['完'] }, say: {}, heals: {}, place: {} };
const stage = (over) => { let s = { ...flow.create({ book: true }), run, seen: run, scene: 'ending', step: 'last', ...over }; const told = []; return { told, get s() { return s; }, go(e) { const r = flow.next(s, e); s = r.state; r.tell.forEach((m) => told.push(m.type)); return r.view; } }; };
const page = (name) => ({ type: 'page', name }), map = (step) => ({ type: 'act', name: 'map', payload: { step } }), parts = (v) => v.parts.filter((p) => !p.data.warm && !(p.data.wait && !p.data.cover)).map((p) => p.name).join(' ');   // 先备着、看不见的那份不算

test('结局 → 路线图 → 护照：页面缩进去再撤，地图等护照画出来才收拢', () => {
  const g = stage(); let v = g.go(page('memento')); assert.deepEqual(g.told, ['tale-done']);
  v = g.go(page('map')); assert.equal(v.scene, 'map'); assert.equal(parts(v), 'run-map story-ending'); assert.ok(v.canvas <= 2); assert.equal(v.parts.find((p) => p.name === 'run-passport').data.hush, true, '图走着的时候护照停手');
  v = g.go(map('up')); assert.equal(v.step, 'go'); assert.equal(parts(v), 'run-map story-ending');
  v = g.go({ type: 'done', part: 'run-map' }); assert.deepEqual(g.told, ['tale-done', 'map-done']); assert.equal(parts(v), 'run-map');
  v = g.go({ type: 'done', part: 'run-map' }); assert.equal(g.told.length, 2, '说两次只算一次');
  v = g.go(page('passport')); assert.equal(parts(v), 'run-passport run-map'); assert.ok(!v.parts[1].data.out); assert.equal(v.parts[0].data.wait, true, '护照在底下备'); assert.ok(v.canvas <= 2);
  v = g.go({ type: 'act', name: 'shown' }); assert.ok(!v.parts[1].data.out && !v.parts[0].data.wait, '备好了才放开演'); v = g.go({ type: 'act', name: 'shown' }); assert.equal(v.parts[1].data.out, true);
  v = g.go(map('gone')); assert.equal(parts(v), 'run-passport');
});
test('结局的字停住：有图可走只先备图，没有才先备护照，画布不超过两块', () => {
  const names = (v) => v.parts.filter((p) => !p.data.hush).map((p) => p.name + (p.data.warm ? ':备' : p.data.wait ? ':等' : '')).join(' ');
  for (const [m, want] of [[true, 'run-map:备'], [false, 'run-passport:等']]) { const g = stage({ map: m }), v = g.go({ type: 'done', part: 'story-ending' }); assert.equal(names(v), 'story-ending ' + want); assert.ok(v.canvas <= 2); if (m) { const w = g.go(map('ready')); assert.equal(names(w), 'story-ending run-map:备 run-passport:等', '图好了，字还停着：接着备护照'); assert.ok(w.canvas <= 2); } }
});
test('站点图没到：先用纸色顶着，不把「等到点了」当成图去画；到了再画上', async () => {
  const { boards } = require(D + '/board.js'), drew = [], ctx = new Proxy({}, { get: (t, k) => (k === 'drawImage' ? (im) => { if (!im || typeof im !== 'object') throw new TypeError('drawImage ' + im); drew.push(im); } : k === 'measureText' ? () => ({ width: 100 }) : k === 'getImageData' ? () => ({ data: new Uint8ClampedArray(576).fill(90) }) : k in t ? t[k] : () => new Proxy({}, { get: () => () => {} })), set: (t, k, v) => { t[k] = v; return true; } });
  const make = (width, height) => ({ width, height, getContext: () => ctx }), pic = { width: 40, height: 30 }; let come;
  await boards({ stops: [{ name: '甲' }], look: 'paper', make, pics: [new Promise((ok) => { come = ok; })], wait: () => Promise.resolve(true), late: 1 }); assert.ok(!drew.includes(pic));
  come(pic); await new Promise((ok) => setTimeout(ok, 30)); assert.ok(drew.includes(pic), '到了没画上');
});
test('开了掷骰：底图取不到也不编街道，只剩底色和这一套的线', () => {
  let def = null; const was = global.Component, wx0 = global.wx; global.Component = (d) => { def = d; }; global.wx = global.wx || {};
  const f = require.resolve(X + '/pages/playkit/components/route-fly/index.js'); delete require.cache[f]; try { require(f); } finally { global.Component = was; global.wx = wx0; }
  const c = { data: { card: { dice: true }, look: 'paper' }, setData(p) { Object.assign(this.data, p); } }; def.methods._street.call(c);
  assert.equal(c._sp, undefined, '还去取编街道那份'); assert.equal(c.data.plain, true); assert.match(c.data.pad, /^background:#/); assert.equal(c.data.src, '');
});
test('代码画的底：四种站数、四种屏，屏幕四角一直落在图上', () => {
  const RF = require(X + '/pages/play/utils/route-fly.js'), TL = require(X + '/pages/playkit/components/route-fly/timeline.js'), { ring } = require(X + '/pages/playkit/utils/fly-land.js'), { opening } = require(X + '/pages/playkit/components/route-fly/beside.js');
  for (const n of [1, 3, 7, 12]) for (const [W, H] of [[320, 568], [375, 667], [390, 844], [430, 932]]) for (const quick of [true, false]) {
    const L = RF.layoutFromOrder(n), [l, t, r, b] = ring(L, [W, H]), tl = opening(L, { W, H, quick }); let bare = 0;
    for (let ms = 0; ms <= tl.T_END; ms += 16) {
      const c = tl.frameAt(ms).cam, q = [[-l, -t], [L.W + r, -t], [L.W + r, L.H + b], [-l, L.H + b]].map(([x, y]) => TL.project(c, { x, y }, W, H, 0.6));
      if (q.some((p) => !p)) continue;   // 角转到镜头后面去了
      const side = (p, a, z) => (z.x - a.x) * (p.y - a.y) - (z.y - a.y) * (p.x - a.x);
      for (const p of [{ x: 0, y: 0 }, { x: W, y: 0 }, { x: W, y: H }, { x: 0, y: H }]) { const s = q.map((a, i) => side(p, a, q[(i + 1) % 4])); if (!(s.every((v) => v >= -1) || s.every((v) => v <= 1))) bare += 1; }
    }
    assert.equal(bare, 0, n + ' 站 ' + W + '×' + H);
  }
});
test('画不出来、一直没走完：照样到护照，不卡住', () => {
  for (const e of [map('fail'), { type: 'broken', part: 'run-map' }]) { const g = stage(); g.go(page('map')); g.go(e); assert.deepEqual(g.told, ['map-done']); const v = g.go(page('passport')); assert.equal(parts(v), 'run-passport story-ending', '结局那一屏留到护照出来'); assert.equal(v.parts[0].data.wait, true); assert.ok(v.canvas <= 2);
    assert.ok(!g.go({ type: 'act', name: 'shown' }).parts[0].data.wait); const w = g.go({ type: 'act', name: 'shown' }); assert.equal(parts(w), 'run-passport story-ending'); assert.equal(parts(g.go({ type: 'tick', key: w.timers.find((x) => x.do === 'cover').key })), 'run-passport'); }
  const g = stage(); const v = g.go(page('map')), t = v.timers.find((x) => x.part === 'run-map'); g.go({ type: 'tick', key: t.key }); assert.deepEqual(g.told, ['map-done']);
});
test('护照一直备不好：图一直盖着，到点换静态画面，不放一本空的出来；放开以后地图没收完也不挡着', () => {
  const g = stage(); g.go(page('map')); g.go({ type: 'done', part: 'run-map' }); let v = g.go(page('passport'));
  assert.ok(v.timers.find((x) => x.do === 'cover').ms >= 20000); const bad = flow.next(g.s, { type: 'tick', key: v.timers.find((x) => x.do === 'cover').key }).view; assert.equal(parts(bad), ''); assert.ok(bad.still && bad.still.btn);
  v = g.go({ type: 'act', name: 'shown' });
  for (const step of ['out', '']) { v = g.go({ type: 'tick', key: v.timers.find((x) => x.do === 'cover').key }); assert.equal(v.step, step); }
});
test('返回：走到一半、等护照的时候都回到故事最后，东西都收走', () => {
  const a = stage(); a.go(page('map')); assert.equal(parts(a.go(page('back'))), ''); assert.equal(a.s.scene, 'read');
  const b = stage(); b.go(page('map')); b.go({ type: 'done', part: 'run-map' }); b.go(page('passport')); assert.equal(parts(b.go(page('back'))), ''); assert.equal(b.s.step, 'over');
  assert.equal(parts(b.go({ type: 'act', name: 'shown' })), '', '晚到的不再叫起来');
});

const story = (nodes) => { const told = []; return { ...methods, told, data: { dice: { page: { passport: { play: { nodes } } } } }, _diceTell: (n) => told.push(n), _diceGoWallet: () => told.push('wallet') }; };
test('先后表：有一站带经纬度就走图；一站都没有、只有没走过的带，直接护照', () => {
  const at = { latitude: .001, longitude: .002 };
  for (const [nodes, want] of [[[{ done: true, ...at }, { done: true }], ['map']], [[{ done: true }, { done: true, latitude: 0, longitude: 0 }], ['passport']], [[{ done: true }, { done: false, ...at }], ['passport']], [[], ['passport']]]) { const p = story(nodes); p._afterFrom('map'); assert.deepEqual(p.told, want); }
  const p = story([{ done: true, ...at }]); p._afterFrom('map'); p._afterDone('map'); p._afterDone('passport'); assert.deepEqual(p.told, ['map', 'passport', 'wallet']); assert.deepEqual(Object.keys(AFTER), ['map', 'passport', 'wallet']);
  const q = story(); q.data.dice.page = null; q._afterFrom('map'); assert.deepEqual(q.told, ['passport']);
});
test('走过的站照走的先后，缺经纬度的是 null', () => {
  const t = trail({ nodes: [{ name: '2 · 乙', done: true, doneAt: 5, latitude: 1, longitude: 2 }, { name: '丙' }, { name: '甲', done: true, doneAt: 3, picUrl: 'p', imgUrl: 'i' }] }, (a) => a);
  assert.deepEqual(t.stops, [{ name: '甲', pic: 'p', lat: null, lng: null }, { name: '乙', pic: '', lat: 1, lng: 2 }]); assert.equal(Object.keys(t.art).length, 5);
});

/* ---------- 画：假显卡、假画布，记下传进去的每一个数 ---------- */
const fake = () => { const log = []; const any = (name) => new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 1 : any(k)), apply: () => any(name) });
  const gl = new Proxy({ drawingBufferWidth: 585, drawingBufferHeight: 1266 }, { get: (o, k) => { if (k in o) return o[k]; if (/^[A-Z0-9_]+$/.test(k)) return k; return (...a) => { if (k === 'getProgramParameter') return a[1] === 'LINK_STATUS' ? true : 16; if (k === 'getShaderParameter') return true; if (k === 'getError') return 0; if (/^tex(Sub)?Image2D$/.test(k) && a[a.length - 1] && a[a.length - 1].getContext) log.canvasUp = (log.canvasUp || 0) + 1; if (k === 'texImage2D' && a.length === 6 && a[5] && a[5].url) (a[5].gl ? (log.tex = log.tex || []) : (log.dead = log.dead || [])).push(a[5].url); if (k === 'isContextLost') return false; if (k === 'getActiveUniform') return { name: 'T L D Z F H K S Q SS V A B C G M w o P fw rt up tv ez'.split(' ')[a[1]] || 'x' }; if (k === 'getActiveAttrib') return { name: ['a', 'b', 'u', 'c', 'm'][a[1]] || 'x' }; if (k === 'texSubImage2D') log.push(k); if (/^(uniform|draw)/.test(k)) log.push(k + a.slice(1).join()); if (k === 'bufferData' && a[2] === 'DYNAMIC_DRAW') log.push(Array.from(a[1]).join()); if (k === 'deleteTexture') log.gone = (log.gone || 0) + 1; if (k === 'createTexture') log.made = (log.made || 0) + 1; return {}; }; } });
  const make = (width, height) => { assert.ok(width <= 1365 && height <= 1365, `画布太大 ${width}×${height}`); let inked = false; const x = new Proxy({}, { get: (o, k) => (k in o ? o[k] : k === 'drawImage' ? (im) => { if (im.boom) throw new Error('boom'); if (im.blank) return; if (im.gl) log.blank = (log.blank || 0) + 1; else { inked = true; if (im.url) (log.drew = log.drew || new Set()).add(im.url); } } : k === 'fillText' ? (s) => { (log.text = log.text || []).push(s); } : k === 'measureText' ? (s) => ({ width: String(s).length * 50 }) : k === 'getImageData' ? (a, b, w, h) => ({ data: new Uint8ClampedArray(w * h * 4).fill(inked ? 255 : 0) }) : k === 'createImageData' ? (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) : /^create/.test(String(k)) ? () => ({ addColorStop() {} }) : () => {}), set: (o, k, v) => { o[k] = v; return true; } }); return { width, height, getContext: () => x }; };
  return { gl, make, log }; };
const film = async (stops, o = {}) => { const f = fake(), [sw, sh] = o.size || [390, 844]; return { ...f, film: await open({ gl: f.gl, make: f.make, sw, sh, look: 'stardust', stops, sheets: { idle: Promise.resolve({}), cheer: Promise.resolve({}), walkf: Promise.resolve({}) }, cell: () => ({ w: 420, h: 420 }), pics: stops.map(() => Promise.resolve(null)), alive: () => true, wait: () => Promise.resolve(true), rest: () => Promise.resolve(), ...o }) }; };
const some = (n, f) => Array.from({ length: n }, (_, i) => ({ name: `第${i + 1}站`, ...f(i) }));
const CASES = { '1 站': some(1, () => ({ lat: .001, lng: .001 })), '3 站': some(3, (i) => ({ lat: .001 * i + .001, lng: .001 + .0006 * (i % 2) })), '9 站': some(9, (i) => ({ lat: .001 + .0012 * i, lng: .001 + .0009 * Math.sin(i * 2) })), '9 站挤在一起': some(9, (i) => ({ lat: .001 + 1e-6 * i, lng: .001 })), '9 站同一个点': some(9, () => ({ lat: .001, lng: .001 })), '横着一条': some(6, (i) => ({ lat: .001, lng: .001 + .002 * i })), '只有一站带经纬度': some(5, (i) => (i === 2 ? { lat: .001, lng: .001 } : { lat: null, lng: null })), '头尾和中间缺': some(7, (i) => ([0, 3, 6].includes(i) ? { lat: null, lng: null } : { lat: .001 * i, lng: .002 })) };
for (const [name, stops] of Object.entries(CASES)) for (const size of [[320, 568], [320, 693], [390, 844], [430, 932]]) test(`摆得下：${name} ${size.join('×')}`, async () => {
  const { film: m } = await film(stops, { size }), [W, H] = size, box = m.boxes(), at = m.at(way.MS);
  box.forEach((r) => { assert.ok(r[0] >= 0 && r[2] <= W && r[1] >= 44 && r[3] <= H, '出屏 ' + r); }); at.forEach(([x, y]) => assert.ok(x > 0 && x < W && y > 0 && y < H, `站出屏 ${x},${y}`));
  for (let i = 0; i < box.length; i++) for (let j = 0; j < i; j++) { const a = box[i], b = box[j], w = Math.min(a[2], b[2]) - Math.max(a[0], b[0]), h = Math.min(a[3], b[3]) - Math.max(a[1], b[1]); assert.ok(w <= 0 || h <= 0 || w * h < 60, `${i} ${j} 两张叠了 ${Math.round(w * h)}`); }
  m.off();
});
test('同一毫秒画两次一样，倒着拨也一样；放掉以后一张贴图不剩，再叫不抛', async () => {
  const { film: m, log } = await film(CASES['9 站']), shot = (t) => { log.length = 0; m.frame(t, t); return log.join('|'); }, a = shot(2333); shot(4600); shot(100); assert.equal(shot(2333), a); assert.notEqual(shot(2400), a);
  const out = (t) => { log.length = 0; m.gone(t, 5000 + t); return log.slice(-6).join('|'); }; out(0); const b = out(200); out(400); assert.equal(out(200), b);
  m.off(); m.off(); assert.equal(log.gone, log.made); m.frame(1, 1); m.gone(1, 1);
});
test('走过的线一根连到宠物脚下：四套每 16 毫秒查一格，停下来看全程以前底图不抢在前面亮，里面也没有另画一条', async () => {
  for (const look of ['stardust', 'paper', 'survival', 'cyber']) for (const n of ['3 站', '9 站']) {
    const { film: m, log } = await film(CASES[n], { look, sheets: Object.fromEntries(['idle', 'cheer', 'walkf', 'walkr', 'walkb'].map((k) => [k, Promise.resolve({})])) }); let seen = 0, was = 0
    for (let t = way.UP; t <= m.ms; t += 16) {
      log.length = 0; m.frame(t, t); const four = log.filter((s) => /^uniform4f/.test(s)).map((s) => s.slice(9).split(',').map(Number)), road = four.find((q) => q[1] === 1 && q[3] === 0 && q[2] === t / 1000); if (!road) continue
      const city = four.find((q) => q[2] === t / 1000 && q[3] === 1), v = log.find((s) => /^-?[\d.]/.test(s)).split(',').map(Number), quads = []; for (let i = 0; i < v.length; i += 78) quads.push({ x: (v[i] + v[i + 13]) / 2, y: v[i + 1], h: v[i + 27] - v[i + 1], m: v.slice(i + 9, i + 13) })
      const spot = quads.find((q) => q.m[0] === 6 && q.m[1] === 2), pet = quads.find((q) => q.m[0] === 4); assert.ok(spot && pet, look + t)
      assert.ok(road[0] >= was - 1e-9, '线往回缩了'); was = road[0]; seen++
      if (t < way.LEAD + way.MS - 1000) { assert.ok(Math.abs(pet.x - spot.x) < 1 && Math.abs(pet.y + pet.h * .955 - spot.y - spot.h / 2) < 1, `${look} ${n} ${t} 脚不在线头上`); assert.ok(city[0] <= road[0] + 1e-9, `${look} ${t} 前面先亮了`) }
    }
    assert.ok(seen > 150 && was > 0.999, look + seen); m.off()
  }
  for (const f of ['stardust', 'paper', 'survival']) { const lit = fs.readFileSync(`${D}/land-${f}.js`, 'utf8'); assert.doesNotMatch(lit, /css\(ink, \.9\)|\[1\.6, \.5\]|far < 7\.5/); }
});
test('连着掉帧轻一档，切后台回来那一下不算', async () => { const { film: m } = await film(CASES['3 站']); for (let i = 0; i < 9; i++) m.pace(40); m.pace(4000); assert.equal(m.level, 0); for (let i = 0; i < 10; i++) m.pace(40); assert.equal(m.level, 1); });
test('一站经纬度都没有：不画，抛出去', async () => { await assert.rejects(film(some(3, () => ({ lat: null, lng: null })))); });
test('备到一半人走了：停手，贴图放干净', async () => { let n = 0; const f = fake(); await assert.rejects(open({ gl: f.gl, make: f.make, sw: 390, sh: 844, look: 'paper', stops: CASES['3 站'], sheets: {}, cell: () => ({}), pics: [null, null, null].map(() => Promise.resolve(null)), wait: () => Promise.resolve(true), rest: () => Promise.resolve(), alive: () => ++n < 3 })); assert.equal(f.log.gone, f.log.made); });

/* ---------- 组件：点、切后台、收掉 ---------- */
async function mount(data, reduced, img, until) {
  const f = fake(); let def, now = 1000, raf = [], drew = []; const real = Date.now, canvas = { width: 0, height: 0, getContext: () => f.gl, createImage: () => picture(true), requestAnimationFrame: (fn) => { raf.push(fn); return raf.length; }, cancelAnimationFrame: () => { raf = []; } };
  // 照手机的规矩：图认建它的那块画布。img(url) 给了就读得到，不给一律下不来
  const made = [], picture = (gl) => { const im = { gl }; let src = ''; Object.defineProperty(im, 'src', { get: () => src, set: (u) => { src = u; if (u) setImmediate(() => Promise.resolve(img && img(u)).then((got) => { if (got) { Object.assign(im, { url: u, width: 420, height: 420 }, got); if (im.onload) im.onload(); } else if (im.onerror) im.onerror(); })); } }); return im; };
  global.Component = (d) => { def = d; }; global.wx = { getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844, pixelRatio: 3 }), createOffscreenCanvas: ({ width, height }) => { const c = f.make(width, height); c.createImage = () => picture(false); made.push(c); return c; } }; delete require.cache[require.resolve(D + '/index.js')]; require(D + '/index.js');
  const seen = [], c = { ...def.methods, data: { ...def.data, look: 'stardust', reduced: !!reduced, data, show: true }, setData(p, cb) { Object.assign(this.data, p); if (cb) cb(); }, triggerEvent: (n, d) => seen.push(n === 'act' ? d.payload.step : n), createSelectorQuery: () => ({ select: () => ({ fields: () => ({ exec: (cb) => cb([{ node: canvas }]) }) }) }) };
  def.lifetimes.attached.call(c); for (let i = 0; i < 1600 && !(until ? until(c) : seen.length); i++) await new Promise((r) => setTimeout(r, 5));
  Date.now = () => now; const tick = (ms) => { for (let t = 0; t < ms; t += 40) { now += 40; const q = raf; raf = []; q.forEach((fn) => fn()); } };
  return { c, def, seen, tick, canvas, drew, log: f.log, made, waiting: () => raf.length, late: (ms) => { now += ms; }, feed(d) { c.data.data = d; def.observers['show, data'].call(c, true, d); }, end() { Date.now = real; def.lifetimes.detached.call(c); delete global.Component; delete global.wx; } };
}
const DATA = { stops: CASES['3 站'], art: {} };
test('组件：走完停住说一次 done；护照画出来才收拢，收完说 gone，画布放掉', async (t) => {
  const m = await mount(DATA); t.after(() => m.end()); assert.deepEqual(m.seen, ['up']); m.tick(4500); assert.deepEqual(m.seen, ['up']); m.tick(400); assert.deepEqual(m.seen, ['up', 'done']); m.tick(3000); m.feed({ ...DATA }); m.tick(200); assert.deepEqual(m.seen, ['up', 'done']); assert.ok(m.c.data.on);
  m.feed({ ...DATA, out: true }); m.feed({ ...DATA, out: true }); m.tick(EXIT + 80); assert.deepEqual(m.seen, ['up', 'done', 'gone']); assert.equal(m.canvas.width, 1); assert.equal(m.waiting(), 0); assert.equal(m.c.data.on, false);
});
test('组件：演满 1.5 秒以前点不算；以后点两下只快进一次', async (t) => { const m = await mount(DATA); t.after(() => m.end()); m.tick(400); for (let i = 0; i < 10; i++) { m.c.onTap(); m.tick(80); } assert.deepEqual(m.seen, ['up'], '早了也跳'); m.tick(400); m.c.onTap(); m.c.onTap(); m.tick(80); m.c.onTap(); m.tick(200); assert.deepEqual(m.seen, ['up', 'done']); });
test('组件：切后台停在那一刻，回来接着走；显卡被收走就重备，不从头来', async (t) => {
  const m = await mount(DATA); t.after(() => m.end()); m.tick(1000); const at = m.c._job.t; m.def.pageLifetimes.hide.call(m.c); assert.equal(m.waiting(), 0); m.late(60000); m.def.pageLifetimes.show.call(m.c); m.tick(40); assert.ok(m.c._job.t - at <= 90); assert.equal(m.waiting(), 1);
  const was = m.c._job; m.def.pageLifetimes.hide.call(m.c); was.gl = { isContextLost: () => true }; m.def.pageLifetimes.show.call(m.c); assert.notEqual(m.c._job, was); assert.ok(m.c._job.t >= at); for (let i = 0; i < 200 && !m.c.data.ready; i++) await new Promise((r) => setTimeout(r, 5)); assert.deepEqual(m.seen, ['up'], '重备不再说一次 up'); m.tick(4500); assert.deepEqual(m.seen, ['up', 'done']);
});
test('组件：减弱动态是短版，事情一样：出来、停住、淡掉', async (t) => { const m = await mount(DATA, true); t.after(() => m.end()); m.tick(1160); assert.deepEqual(m.seen, ['up', 'done']); m.feed({ ...DATA, out: true }); m.tick(480); assert.deepEqual(m.seen, ['up', 'done', 'gone']); });
test('组件：走到一半拆掉，什么都不留', async (t) => { const m = await mount(DATA); m.tick(500); const { canvas } = m; m.end(); assert.equal(canvas.width, 1); assert.equal(m.c._job, null); assert.equal(m.waiting(), 0); });

const PICS = { stops: CASES['3 站'].map((s, i) => ({ ...s, pic: `pic${i}` })), art: Object.fromEntries(['idle', 'walkf'].map((k) => [k, { url: `pet-${k}`, w: 420, h: 420 }])), map: null };
const warned = (t) => { const out = [], was = console.warn; console.warn = (s) => out.push(String(s)); t.after(() => { console.warn = was; }); return out; };
test('组件：站图和宠物画得出来（手机上图认建它的画布）；远景照旧直接上贴图；离页全放掉', async (t) => {
  const warns = warned(t), m = await mount({ ...PICS, warm: true, far: { src: 'far-big', tiny: 'far-tiny' } }, false, () => ({})); t.after(() => m.end());
  for (let i = 0; i < 400 && !(m.c._job && m.c._job.full); i++) await new Promise((r) => setTimeout(r, 5));
  assert.ok(m.c._job.full, '底没备好'); assert.equal(m.log.blank || 0, 0, '有图画过去是空的'); assert.deepEqual([...m.log.drew].sort(), ['pet-idle', 'pet-walkf', 'pic0', 'pic1', 'pic2']);
  assert.ok(m.log.tex.includes('far-big')); assert.deepEqual(m.log.dead || [], [], '直接上贴图的图建错了画布'); assert.deepEqual(warns, []); assert.equal(m.log.canvasUp || 0, 0, '二维画布直接交给显卡了');
  m.end(); assert.ok(m.made.every((c) => c.width <= 1 && c.height <= 1), '画布没放掉');
});
test('组件：图读到了、画出来却是空的，当没取到：站牌写站名，宠物那个动作不要，报一行不写地址', async (t) => {
  const warns = warned(t), m = await mount({ ...PICS, warm: true }, false, (u) => ({ blank: u === 'pic1' || u === 'pet-walkf' })); t.after(() => m.end());
  for (let i = 0; i < 400 && !(m.c._job && m.c._job.full); i++) await new Promise((r) => setTimeout(r, 5));
  assert.ok(m.log.text.join('').includes('第2站'), '空图那一站没写站名');
  assert.deepEqual(warns.filter((s) => /空的/.test(s)).sort(), ['[run-map] 宠物画出来是空的', '[run-map] 站图画出来是空的']);
  m.c._begin(m.c._job); m.tick(4900); assert.ok(m.seen.includes('done')); assert.equal(warns.filter((s) => /空的/.test(s)).length, 2);
});

const ready = async (f) => { for (let i = 0; i < 1600 && !f(); i++) await new Promise((r) => setTimeout(r, 5)); assert.ok(f(), '等不到'); };
test('组件：二维画布读成像素数组传，透明的先乘好', async () => {
  const sent = [], f = fake(), gl = new Proxy(f.gl, { get: (o, k) => (k === 'texSubImage2D' ? (...a) => sent.push(a[a.length - 1]) : o[k]) });
  const make = (width, height) => { const c = f.make(width, height), x = c.getContext('2d'); return { width, height, getContext: () => new Proxy(x, { get: (o, k) => (k === 'getImageData' ? (a, b, w, h) => { const d = new Uint8ClampedArray(w * h * 4); for (let i = 0; i < d.length; i += 4) d.set([200, 100, 51, 128], i); return { data: d }; } : o[k]) }) }; };
  const m = await open({ gl, make, sw: 390, sh: 844, look: 'stardust', stops: CASES['3 站'], sheets: {}, cell: () => ({}), pics: [null, null, null].map(() => Promise.resolve(null)), alive: () => true, wait: () => Promise.resolve(true), rest: () => Promise.resolve() });
  assert.ok(sent.length > 1); for (const d of sent) { assert.ok(d instanceof Uint8Array); assert.deepEqual([...d.slice(0, 4)], [100, 50, 26, 128]); } m.off();
});
test('组件：宠物那张画的时候抛错，当没有那一个，路线照走', async (t) => {
  warned(t); const m = await mount({ ...PICS, warm: true }, false, (u) => ({ boom: u === 'pet-walkf' || u === 'pic1' })); t.after(() => m.end());
  await ready(() => m.c._job && m.c._job.full); m.c._begin(m.c._job); m.tick(4900); assert.ok(m.seen.includes('done'), m.seen.join()); assert.ok(!m.seen.includes('fail')); assert.ok(m.log.text.join('').includes('第2站'));
});
test('组件：图一张都没到，点下去也能走；不带底图那份不等图', async (t) => {
  const art = Object.fromEntries(['idle', 'cheer', 'walkf', 'walkr', 'walkb'].map((k) => [k, { url: `pet-${k}`, w: 420, h: 420 }]));
  const warns = warned(t), f0 = performance.now(), m = await mount({ ...PICS, art, warm: true, far: { src: 'a', tiny: 'b' } }, false, () => new Promise(() => {}), (c) => c._job && c._job.bare); t.after(() => m.end());
  const ms = Math.round(performance.now() - f0); t.diagnostic(`挂上到能走 ${ms} 毫秒`); assert.ok(m.c._job.bare && ms < 1500, `备了 ${ms} 毫秒`); assert.ok(!m.c._job.full);
  m.c._begin(m.c._job); assert.deepEqual(m.seen, ['up']); assert.ok(m.c.data.ready); assert.deepEqual(warns, ['[run-map] 走了，备了不到 1 秒，不带底图']); m.tick(4900); assert.deepEqual(m.seen, ['up', 'done']);
});
test('组件：图晚到，走的时候不读画布不传图，停下来再补上', async (t) => {
  warned(t); const come = [], m = await mount({ ...PICS, warm: true }, false, () => new Promise((ok) => come.push(ok))); t.after(() => m.end());
  await ready(() => m.c._job && m.c._job.bare); m.c._begin(m.c._job); m.tick(400); come.forEach((ok) => ok({})); const sent = () => m.log.filter((s) => /^texSub/.test(s)).length;
  const was = sent(); await new Promise((r) => setTimeout(r, 100)); m.tick(400); assert.equal(sent(), was, '走着就传了'); assert.ok(!(m.log.drew || new Set()).has('pet-idle'));
  m.tick(4200); await ready(() => sent() > was && ['pet-idle', 'pic0'].every((u) => (m.log.drew || new Set()).has(u)));
});
test('组件：跳过报得出原因：没有 WebGL、没备好停在哪一步', async (t) => {
  const warns = warned(t), m = await mount(DATA); t.after(() => m.end());
  const job = m.c._job; m.c._close(); warns.length = 0; m.canvas.getContext = () => null; m.feed({ ...DATA }); await ready(() => m.seen.includes('fail')); assert.deepEqual(warns, ['[run-map] 跳过：没有 WebGL']);
  warns.length = 0; m.seen.length = 0; const c = m.c; c._mount = (j) => { j.step = 'board'; }; m.feed({ ...DATA, warm: true }); assert.notEqual(c._job, job); c._begin(c._job); await ready(() => m.seen.includes('fail')); assert.deepEqual(warns, ['[run-map] 跳过：没备好，在画站牌']); assert.deepEqual(m.seen, ['wait', 'fail']);
});

test('组件：结局刚出来就点，也演得成', async (t) => {
  warned(t); const m = await mount({ ...PICS, warm: true }, false, undefined, (c) => c._job); t.after(() => m.end());
  assert.ok(!m.c._job.bare && !m.c._job.film, '这一条要在还没备好的时候点'); m.feed({ ...PICS }); assert.deepEqual(m.seen, ['wait']); assert.ok(m.c.data.wait);
  await ready(() => m.seen.includes('up') || m.seen.includes('fail')); assert.deepEqual(m.seen, ['wait', 'up']); assert.ok(!m.c.data.wait); m.tick(4900); assert.deepEqual(m.seen, ['wait', 'up', 'done']);
});
test('组件：永远备不好：等 6 秒才去护照；等的时候再点不算', async (t) => {
  warned(t); const m = await mount(DATA); t.after(() => m.end()); const c = m.c; c._close(); c._mount = () => {};
  const start = () => { m.seen.length = 0; m.feed({ ...DATA, warm: true }); m.feed({ ...DATA }); };
  start(); const f0 = performance.now(); await new Promise((r) => setTimeout(r, 1200)); c.onTap(); c.onTap(); assert.deepEqual(m.seen, ['wait'], '没等就走了'); await ready(() => m.seen.includes('fail')); const ms = performance.now() - f0; assert.ok(ms > 5800 && ms < 7500, `等了 ${ms}`); assert.equal(c._job, null);
});

test('手机上看得见：不用 fixed，自己那一层铺满，开了 virtualHost', () => {
  const css = fs.readFileSync(D + '/index.wxss', 'utf8'); for (const f of ['index.wxss', 'index.wxml', 'index.js']) assert.doesNotMatch(fs.readFileSync(path.join(D, f), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, ''), /fixed/);
  for (const k of ['.rm {', '.rm__cv {']) assert.match(css.slice(css.indexOf(k)).split('}')[0], /position: absolute; left: 0; top: 0; width: 100%; height: 100%/); assert.match(fs.readFileSync(D + '/index.js', 'utf8'), /virtualHost: true/); assert.doesNotMatch(css, /@keyframes/);
});
