/* 组件外壳：监听什么时候开、什么时候关，拒绝、没有、不回话各怎么办。假的 wx、假的时间 */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), path = require('path'), { world } = require('../../run-open/test/kit/mount.js'), { ground } = require('./fake/ground.js'), { createServer, CASES } = require('../demo.js'), { SAY, G } = require('../engine/guide.js');
const DIR = path.join(__dirname, '..');
/* 没有画布：平面的两颗。reads：真的有读数进来 */
const scene = (o, name = 'mid-win', more) => {
  const w = world(Object.assign({ noCanvas: true, wire: c => { const pet = ground(390, 844); c.selectComponent = () => pet; c.properties = c.data; } }, o)), v = createServer(CASES[name]);
  const m = w.mount(DIR, Object.assign({ show: true, look: 'stardust', pal: 'default', pet: 'peng', run: v.state(), data: { kind: CASES[name].kind } }, more)); let u = 0;
  const go = async (ms, amp) => { for (let t = 0; t < ms; t += 16) { u += 0.016; const x = amp ? amp * Math.sin(2 * Math.PI * 3.5 * u) / 9.80665 : 0; if (o && o.reads && w.accOn) [...w.acc].forEach(f => f({ x, y: -0.76, z: -0.64 })); await w.T.go(16); } };
  const end = () => { try { m.detach(); assert.equal(w.left().sensors, 0); assert.equal(w.left().timers, 0); } finally { w.end(); } }; return { w, m, v, go, end, d: m.c.data, rolls: () => m.of('act').filter(q => q.type === 'roll').length, wait: async () => { for (let i = 0; i < 400 && !m.c.data.guide; i++) await go(16); assert.equal(m.c.data.guide, true); } };
};
const run = (name, f) => test(name, async () => { const q = f(); await q; });
run('先出字，400 毫秒以后才开；先 start 再挂；摇了就掷一次，掷完关掉', async () => {
  const s = scene({ reads: true }); try { await s.wait(); assert.equal(s.d.guideText, SAY.shake); assert.equal(s.w.accOn, 0); await s.go(G.hear - 80); assert.equal(s.w.accOn, 0); await s.go(160); assert.equal(s.w.accOn, 1); assert.deepEqual(s.w.order.slice(0, 2), ['acc.start', 'acc.on']); await s.go(600); await s.go(900, 24); assert.equal(s.rolls(), 0); await s.go(600); assert.equal(s.rolls(), 1); assert.equal(s.w.accOn + s.w.acc.size, 0); } finally { s.end(); }
});
run('不同意：换成往上划，这一次不再问', async () => { const s = scene({ noSensor: 'refuse' }); try { await s.wait(); await s.go(600); assert.equal(s.d.guideText, SAY.swipe); assert.equal(s.d.phone, false); s.m.hide(); await s.go(100); s.m.show(); await s.go(2000); assert.equal(s.w.order.filter(q => q === 'acc.start').length, 1); s.m.c.onCast(); await s.go(100); assert.equal(s.rolls(), 1); } finally { s.end(); } });
run('没有这个接口：一出来就是往上划', async () => { const s = scene({ noSensor: 'gone' }); try { await s.wait(); assert.equal(s.d.guideText, SAY.swipe); await s.go(1500); assert.equal(s.w.accOn, 0); } finally { s.end(); } });
run('开了没读数：换成往上划；后来读数来了（刚点同意）再换回来', async () => { const o = {}, s = scene(o); try { await s.wait(); await s.go(G.hear + G.mute + 200); assert.equal(s.d.guideText, SAY.swipe); o.reads = true; await s.go(100); assert.equal(s.d.guideText, SAY.shake); assert.equal(s.w.order.filter(q => q === 'acc.start').length, 1); } finally { s.end(); } });
for (const need of [true, false]) run(`说明还没答就走开了，回来：${need ? '还没同意，不再问' : '已经同意，接着听'}`, async () => {
  const s = scene({ wx: { getPrivacySetting: q => q.success({ needAuthorization: need }) } }); try { await s.wait(); await s.go(600); s.m.hide(); assert.equal(s.w.accOn, 0); await s.go(200); s.m.show(); await s.go(200); assert.equal(s.w.accOn, need ? 0 : 1); assert.equal(s.d.guideText, need ? SAY.swipe : SAY.shake); } finally { s.end(); }
});
run('切后台、按返回都关掉；回来再开', async () => { const s = scene({ reads: true }); try { await s.wait(); await s.go(900); assert.equal(s.w.accOn, 1); s.m.hide(); assert.equal(s.w.accOn, 0); await s.go(200); s.m.show(); await s.go(100); assert.equal(s.w.accOn, 1); s.m.set({ data: { kind: 'mid', back: true } }); assert.equal(s.w.accOn, 0); await s.go(900, 24); await s.go(500); assert.equal(s.rolls(), 0); } finally { s.end(); } });
run('故事里的骰子也在听：读数只给掷骰这一层；这边放手，那边接着听，传感器不关', async () => {
  const { holdAccelerometer } = require('../../../../../utils/play-shake.js'), s = scene({ reads: true }); let n = 0; try { const free = holdAccelerometer(globalOf().wx, () => { n++; }); await s.go(100); assert.ok(n > 0); await s.wait(); await s.go(700); const k = n; await s.go(300); assert.equal(n, k); await s.go(900, 24); await s.go(500); assert.equal(s.rolls(), 1); assert.ok(n > k); assert.equal(s.w.accOn, 1); free(); assert.equal(s.w.accOn, 0); } finally { s.end(); }
});
function globalOf() { return require('node:vm').runInThisContext('this'); }
