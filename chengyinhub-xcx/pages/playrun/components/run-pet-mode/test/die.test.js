/* 骰子、光圈、饼干渣、本章走完、相片、气泡：node test/die.test.js */
const assert = require('assert'), path = require('path'), fs = require('fs'), F = require('../../run-die/test/fake.js'), { shown, flush } = require('../../run-die/test/help.js');
const { createDie } = require('../die.js'), G = require('../games/index.js'), C = require('../cam.js'), { LEG } = require('./extra-demo.js'), { bubble } = require('../../run-ground/talk.js'), { createFx } = require('../../run-ground/fx.js');
const XCX = path.resolve(__dirname, '../../../../..'), LIB = process.env.PET_LIB || path.join(XCX, 'tests/playrun/pet/lib'), DIR = 'pages/playrun/components/run-pet-mode/index';
const list = [], it = (n, f) => list.push([n, f]), pen = (w, h) => ({ width: w, height: h, getContext: () => null });
const die = o => { const cam = C.make(o.W || 390, o.H || 844), canvas = F.canvas(), hits = [], D = createDie(Object.assign({ canvas, W: 390, H: 844, dpr: 2, hor: cam.hor, look: 'paper', pal: 'red', clock: F.clock(), canvas2d: () => null, onHit: h => hits.push(h) }, o)); return { D, cam, canvas, hits }; };
const run = async (D, p, max = 9000) => { let r, t = 0; p.then(v => { r = v; }); await flush(); while (r === undefined && t < max) { D.scene.tick(1000 / 60); t += 1000 / 60; await flush(); } assert.notStrictEqual(r, undefined, '没停'); return t; };

it('二十个数、三种屏：停下来朝人的就是那个数，离原来的地方不远，没出屏', async () => {
  for (const [W, H] of [[390, 844], [320, 568], [430, 932]]) for (const [id, r] of [['d20', 2.35], ['dice', 2.35]]) {
    const g = G.get(id), v = g.view(g.start({ seed: 3, w: W, h: H, leg: Object.assign({ play: id }, LEG[id]) })).die, q = die({ W, H }), { D, cam } = q; assert.strictEqual(v.r, r); assert(D.put(v)); let far = 0, long = 0, close = 0; /* 平时离原处 1～2；机器忙、来不及挑好的时候，最远停在四条边上，不到 8 */
    for (let n = 1; n <= 20; n++) { long = Math.max(long, await run(D, D.roll(n))); const b = D.scene, s = D.look(), x = C.px(cam, s.d, s.x, 0).x, w = r * cam.f / s.d; assert.strictEqual(shown(s.body, b.view).num, n, id + ' ' + W + ' 掷 ' + n); close = Math.max(close, v.d - s.d); far = Math.max(far, Math.hypot(s.x - v.x, s.d - v.d)); assert(x - w > 0 && x + w < W, id + ' ' + W + ' 出屏了 ' + x); }
    assert(far < 8, id + ' 滚太远 ' + far); assert(close < 1.8, id + ' 滚到跟前盖住它了 ' + close); assert(long < 4600, '滚太久 ' + long); assert(q.hits.length > 20, '没有磕地'); D.free(); Object.keys(q.canvas.live).forEach(k => assert.strictEqual(q.canvas.live[k], 0, k + ' 没收'));
  }
});
it('没有 WebGL、着色器编不过、减弱动态：该退的退，该停的马上停', async () => {
  assert.strictEqual(die({ canvas: { getContext: () => null } }).D, null); assert.strictEqual(die({ canvas: { getContext: () => { throw new Error('x'); } } }).D, null);
  const c = F.canvas(), gl = c.getContext(), bad = new Proxy(gl, { get: (o, k) => k === 'getShaderParameter' ? () => false : gl[k] }), D = die({ canvas: Object.assign(c, { getContext: () => bad }) }).D; assert(D); assert.strictEqual(D.put({ n: 20, d: 22, x: 0, r: 2 }), false); assert(!D.up);
  const s = die({ reduced: true }).D; s.put({ n: 20, d: 22, x: 0, r: 2, drop: 1 }); let ok; s.roll(7).then(v => { ok = v; }); await flush(); assert.strictEqual(ok, true); s.glow(true); s.free();
});
it('颜色跟着二十种配色走', () => { const seen = new Set(); for (const look of ['stardust', 'paper', 'survival', 'cyber']) for (const pal of ['default', 'blue', 'red', 'yellow', 'white']) { const D = die({ look, pal }).D; seen.add(D.scene.skin.base + D.scene.skin.ink); D.free(); } assert.strictEqual(seen.size, 20); });
it('气泡：宠物模式最宽 250、不高过 188；玩的时候字小一号；掷骰的不变', () => {
  const o = { x: 195, top: 420, body: 230, W: 390, H: 844 }, t = '或者拨 12356，有人会听你说，还可以坐到有人的地方去。'; const p = bubble(t, { ...o, kind: 'pop' }), q = bubble('痒！', { ...o, kind: 'pop' }), s = bubble('痒！', { ...o, kind: 'small' }), d = bubble(t, o);
  assert(p.w <= 250 && d.w <= 270 && s.size === 15 && q.size === 16, [p.w, d.w, s.size, q.size].join()); assert.strictEqual(p.top + p.h + 10, 420); assert.strictEqual(d.top + d.h + 12, 420); assert.strictEqual(bubble('痒！', { ...o, top: 200, body: 40, kind: 'pop', x: 40 }).top, 188);
});
it('光圈：内外半径差一成多，0.6 秒扩完就没', () => { const fx = createFx(pen); fx.halo({ X: 0, s: 27 }, 4); assert(fx.live); const E = []; const x = new Proxy({}, { get: (o, k) => k === 'ellipse' ? (...a) => E.push(a[2]) : () => {}, set: () => true }), v = { w: 390, h: 844, hor: 299 }; fx.low(x, v, { kind: 'paper', acc: '#ae3826', life: 6 }, 0, { s: 0 }, 1); assert.strictEqual(E.length, 2); assert(Math.abs(E[1] / E[0] - .8) < .01); fx.step(.3, { life: 6 }); fx.low(x, v, { kind: 'paper', acc: '#ae3826', life: 6 }, 0, { s: 0 }, 1); assert(E[2] > E[0] * 2); fx.step(.31, { life: 6 }); assert(!fx.live); });

if (fs.existsSync(path.join(LIB, 'host.js'))) {
  const { createEnv } = require(path.join(LIB, 'host.js')), RUN = { v: 1, enabled: true, deeds: [], gifts: [], pet: 'mian' };
  const open = (d, p, o) => { const e = createEnv(Object.assign({ root: XCX }, o)), i = e.make(DIR, Object.assign({ show: true, look: 'paper', pal: 'default', run: RUN, data: Object.assign({ leg: null, anchor: 1, seed: 5, art: { base: 'x' } }, d) }, p)), x = { e, i, told: [], drawn: [] }, tell = i.self.tell; i.self.tell = function (m, a, ...r) { x.told.push([m, a, e.clock.now]); if (m === 'things') x.drawn = a; return tell.call(this, m, a, ...r); }; x.cls = c => i.find(n => String(n.at.class || '').split(/\s+/).includes(c)); x.of = m => x.told.filter(q => q[0] === m); return x; };
  const clean = x => assert(!x.e.errors.length, x.e.errors.map(q => q.stack || q).join('\n')), leg = (play, o) => Object.assign({ play, stop: 3, m: 0, m0: 300, arrived: true, got: true, carry: 'card' }, LEG[play] || { thing: 'clock', part: 'hand' }, o);
  it('到了：每 1.5 秒一圈；做成过、路上、减弱动态都没有', async () => {
    const x = open({ leg: leg('strike') }); await x.e.clock.wait(1000); const n = x.of('halo').length; await x.e.clock.wait(6000); const h = x.of('halo'); assert(h.length - n === 4, '六秒 ' + (h.length - n) + ' 圈'); assert(h.every(q => q[1].big === 3.2 && Number.isFinite(q[1].x))); clean(x);
    for (const o of [{ done: true }, { arrived: false, m: 200 }]) { const y = open({ leg: leg('strike', o) }); await y.e.clock.wait(4000); assert(!y.of('halo').length); }
  });
  it('敲中：东西脚下扩一圈大的', async () => { const x = open({ leg: leg('strike') }); await x.e.clock.wait(1500); x.i.self.start(); x.told.length = 0; for (let k = 0; k < 400 && !x.of('halo').length; k++) { const d = x.i.self.gs && x.i.self.g.view(x.i.self.gs).dial; if (d && d.hot && x.i.self.gs.wait <= 0) x.i.self.feed('down', { x: 200, y: 300 }); await x.e.clock.tick(33); } assert.strictEqual(x.of('halo')[0][1].big, 4); clean(x); });
  it('吃饼干：嚼三下，每下掉两粒，饼干色', async () => { const x = open({ leg: null }); await x.e.clock.wait(1500); x.told.length = 0; x.i.self.eat(); await x.e.clock.wait(1500); const p = x.of('puff').filter(q => q[1].color); assert.strictEqual(p.length, 3); assert(p.every(q => q[1].n === 2 && q[1].up > 0)); assert.strictEqual(p[1][2] - p[0][2] >= 160, true); clean(x); });
  it('本章走完：欢呼、说一句、出「回到故事」，回去时带上 end；没走完的不出', async () => {
    const x = open({ over: true }), said = []; const g = x.i.self.speak; x.i.self.speak = function (l) { said.push(...l); return g.call(this, l); }; await x.e.clock.wait(600); assert(x.i.self.data.fin); assert.deepStrictEqual(said, ['走完啦，歇会儿？']); assert(x.of('act').some(q => q[1] === 'cheer')); const b = x.cls('rm__btn'); assert.strictEqual(b.length, 1); assert(x.cls('rm__ball').length, '还能接着玩'); x.i.tap(b[0]); const d = x.i.events.filter(q => q.n === 'done'); assert.strictEqual(d.length, 1); assert.strictEqual(d[0].d.end, true); clean(x);
    const y = open({}); await y.e.clock.wait(600); assert(!y.cls('rm__btn').length); const z = open({ leg: leg('strike', { arrived: false, m: 30 }) }); await z.e.clock.wait(600); z.i.props({ data: { leg: null, over: true, anchor: 1 } }); await z.e.clock.wait(300); assert(z.i.self.data.fin); assert.strictEqual(z.cls('rm__btn').length, 1); clean(z);
  });
  it('拍照赢了：三张留着，不盖章；再来一次就收掉', async () => {
    const x = open({ leg: leg('pose') }); await x.e.clock.wait(1500); x.i.self.start(); for (let k = 0; k < 2000 && x.i.self.gs; k++) { if (x.i.self.gs.st === 'yes') x.i.self.tapBtn(); await x.e.clock.tick(33); } await x.e.clock.wait(1500);
    assert(x.i.self.data.end && x.i.self.data.end.win); const n = x.drawn.filter(q => /^s\d/.test(q.id)).length; assert(n >= 3, '相片 ' + n); assert(!x.drawn.some(q => q.id === 'paper'), '盖章了'); x.i.self.again(); await x.e.clock.wait(200); assert(!x.i.self.keep && !x.drawn.some(q => /^s\d/.test(q.id))); clean(x);
  });
  it('玩掷骰：最多两块画布，玩完收掉；画布起不来也玩得完，赢了给饼干', async () => {
    for (const id of ['dice', 'd20']) for (const gl of [0, 1]) for (const reduced of [false, true]) {
      const x = open({ leg: leg(id, id === 'd20' ? { dc: 2 } : {}), seed: 9 }, { reduced }); if (gl) { const cv = x.i.canvas; x.i.canvas = n => { const c = cv(n); if (n.at.id === 'die' && !c.gl) { c.gl = F.canvas(); c.getContext = () => c.gl.getContext(); } return c; }; }
      await x.e.clock.wait(1500); const snack = x.i.self.snack; x.i.self.start(); await x.e.clock.wait(1500); assert.strictEqual(!!(x.i.self.dz && x.i.self.dz.up), !!gl, id + ' 骰子 ' + gl); assert.strictEqual(x.drawn.some(q => q.id === 'die'), !gl, id + ' 顶着的那张 ' + gl);
      const live = gl && x.i.self.dz; let k = 0; for (; k < 1500 && x.i.self.gs; k++) { if (x.i.self.data.btn) x.i.self.tapBtn(); await x.e.clock.tick(33); await flush(); } assert(!x.i.self.gs, id + ' 没玩完'); await x.e.clock.wait(1500); assert(x.e.wmax <= 2, '画布 ' + x.e.wmax); assert(!x.i.self.data.dieOn && !x.i.self.dz); if (live) assert.strictEqual(live.scene.size.owned, 0);
      if (x.i.self.data.end.win) assert.strictEqual(x.i.self.snack, snack + 1); clean(x); x.i.self.close(); assert.strictEqual(x.e.clock.count(), 0, '还有计时器');
    }
  });
  it('掷到一半显卡丢了、页面藏起来、中途退出：都不卡住', async () => {
    const x = open({ leg: leg('d20') }), cv = x.i.canvas; let lost = false; x.i.canvas = n => { const c = cv(n); if (n.at.id === 'die' && !c.gl) { c.gl = F.canvas(); const g = c.gl.getContext(), p = new Proxy(g, { get: (o, k) => k === 'isContextLost' ? () => lost : g[k] }); c.getContext = () => p; } return c; };
    await x.e.clock.wait(1500); x.i.self.start(); await x.e.clock.wait(1500); assert(x.i.self.dz.up); x.i.self.tapBtn(); await x.e.clock.wait(400); lost = true; await x.e.clock.wait(100); assert(!x.i.self.dz); await x.e.clock.wait(4000); assert(x.i.self.data.end, '卡住了'); clean(x); lost = false;
    x.i.self.again(); await x.e.clock.wait(1500); x.i.self.tapBtn(); await x.e.clock.wait(300); x.i.page('hide'); assert.strictEqual(x.e.clock.count(), 0); x.i.page('show'); await x.e.clock.wait(200); x.i.self.quit(); await x.e.clock.wait(100); assert(!x.i.self.dz && !x.i.self.data.dieOn); clean(x);
  });
} else console.log('组件那几项没跑：还没有 ' + LIB);
(async () => { let bad = 0; for (const [n, f] of list) { try { await f(); console.log('过\t' + n); } catch (e) { bad++; console.log('没过\t' + n + '\t' + String(e.stack || e).split('\n').slice(0, 4).join(' | ')); } } process.exit(bad ? 1 : 0); })();
