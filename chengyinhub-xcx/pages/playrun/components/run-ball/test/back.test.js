'use strict'
// 按返回：每个时刻收一次，撞了几下报出去，再进来接着撞；交出去的照算
const test = require('node:test'), assert = require('node:assert'), path = require('node:path')
const { world, NONE } = require('../../run-open/test/kit/mount.js'), { RUN, reply } = require('../demo.js'), DIR = path.join(__dirname, '..')
const FROM = { x: 120, y: 420 }, at = (x, y) => ({ touches: [{ clientX: x, clientY: y }], changedTouches: [{ clientX: x, clientY: y }] })
const left = (g) => g.hits.reduce((a, n) => a + 3 - n, 0), till = async (w, f, ms = 60000) => { for (let t = 0; t < ms && !f(); t += 16) await w.T.go(16); assert.ok(f(), '没走到那一刻') }
const half = async (w, m) => till(w, () => m.c._game && left(m.c._game) <= 3 && left(m.c._game) > 0)
const WHEN = {
  画布还没到: async () => {}, 球刚掉: (w) => w.T.go(200), 撞到一半: half,
  手里正晃着: async (w, m) => { await w.T.go(1500); m.call('onDown', at(200, 400)); for (let i = 0; i < 6; i++) { m.call('onMove', at(200 + (i % 2 ? 60 : -60), 400)); await w.T.go(48) } },
  心正飞上去: async (w, m) => till(w, () => m.of('act').some((a) => a.type === 'heal')), 等服务器: async (w, m) => { await till(w, () => m.c._game && m.c._game.phase === 'wait'); await w.T.go(200) },
  没连上等你点: async (w, m) => { await till(w, () => m.c._game && m.c._game.phase === 'wait'); m.call('fail'); await w.T.go(300) },
  活过来了: async (w, m) => { await till(w, () => m.of('act').some((a) => a.type === 'heal')); m.set({ run: reply(RUN.hp, m.of('act').find((a) => a.type === 'heal').payload) }); await till(w, () => m.c._game.phase === 'cheer') },
}
for (const [name, walk] of Object.entries(WHEN)) for (const reduced of [false, true]) test(name + (reduced ? '（减弱动态）' : '') + '：收一次，收干净，再进来接着撞', async () => {
  const w = world(); try {
    const m = w.mount(DIR, { show: true, run: RUN.hp, reduced, data: { from: FROM } }); if (name !== '画布还没到') await w.T.go(16); await walk(w, m)
    const g = m.c._game, hits = g && g.hits, p = g && { x: g.sim.b.x, y: g.sim.b.y }, heals = m.of('act').filter((a) => a.type === 'heal').length
    m.set({ data: { from: FROM, back: true } }); const kept = m.of('act').filter((a) => a.type === 'keep')
    if (g) { assert.equal(m.data.back, true); assert.equal(m.data.talk, false); if (name !== '活过来了') assert.deepEqual(kept.map((k) => k.payload.state.hits), [hits]); assert.deepEqual(m.of('cue').filter((c) => c.do === 'quiet').map((c) => c.args[0]), [true, false], '字马上回来') }
    assert.equal(w.left().sensors, 0, '感应马上放手'); const n = m.c.events.length
    m.set({ data: { from: FROM, back: true, marks: {} } }); m.call('onDown', at(100, 300)); m.call('onMove', at(300, 300)); m.call('onUp', {}); m.call('fail'); m.set({ run: reply(RUN.hp, { what: 'hp', seq: 0 }) })
    if (g) { await w.T.go(reduced ? 120 : 400); assert.ok(m.c._game, '淡完以前还在'); if (!reduced) { const b = g.sim.b, far = (q) => Math.hypot(q.x - 120, q.y - 420); assert.ok(g.view().size < 0.2); assert.ok(far(b) <= far(p) * 0.2 + 1, '球回到掉下来的地方') } }
    await w.T.go(260); assert.equal(m.data.on, false); await w.T.go(9000); assert.equal(m.c.events.length, n, '收的时候不再报'); assert.equal(m.of('done').length, 0); assert.deepEqual(w.left(), NONE); m.detach()
    if (!kept.length) return
    const q = w.mount(DIR, { show: true, run: RUN.hp, reduced, data: { from: FROM, kept: kept[0].payload.state } }); await w.T.go(100); assert.ok(q.c._game.hits.every((x, i) => x >= hits[i]), '撞了几下还在')
    await till(w, () => q.of('act').some((a) => a.type === 'heal')); const a = q.of('act').filter((x) => x.type === 'heal'); assert.deepEqual(a.map((x) => x.payload.seq), [0], '同一场同一个号，服务器不会多补'); assert.ok(heals <= 1)
    q.set({ run: reply(RUN.hp, a[0].payload) }); await w.T.go(4000); assert.equal(q.of('done').length, 1); q.detach(); assert.deepEqual(w.left(), NONE)
  } finally { w.end() }
})
test('别的场次、坏掉的那一份不认', async () => {
  const w = world(); try { for (const kept of [{ at: '9000001:hp:1:3', hits: [3, 3] }, { at: '9000001:hp:0:3' }, 'x']) { const m = w.mount(DIR, { show: true, run: RUN.hp, data: { kept } }); await w.T.go(60); assert.deepEqual(m.c._game.hits, [0, 0]); m.detach() } } finally { w.end() }
})
test('没给位置：原地缩没；没拆就再打开也能开', async () => {
  const w = world(); try { const m = w.mount(DIR, { show: true, run: RUN.hp }); await w.T.go(900); const g = m.c._game, x = g.sim.b.x; m.set({ data: { back: true } }); await w.T.go(300); assert.equal(g.sim.b.x, x); assert.ok(g.view().size < 0.2); await w.T.go(400); assert.equal(m.data.on, false); m.set({ data: {} }); await w.T.go(300); assert.deepEqual([m.data.on, m.data.vis, m.data.back], [true, true, false]); m.detach(); assert.deepEqual(w.left(), NONE) } finally { w.end() }
})
test('进出 30 次：画布、定时器、感应都不涨', async () => {
  const w = world(); try { const list = [WHEN.画布还没到, WHEN.球刚掉, (q) => q.T.go(1800), WHEN.手里正晃着]; for (let i = 0; i < 30; i++) { const m = w.mount(DIR, { show: true, run: RUN.all, data: { from: FROM } }); await list[i % 4](w, m); m.set({ data: { from: FROM, back: true } }); await w.T.go(i % 3 ? 640 : 96); m.detach(); await w.T.go(16); assert.deepEqual(w.left(), NONE, '第 ' + (i + 1) + ' 次'); assert.ok(!m.c.late) } } finally { w.end() }
})
