'use strict'
// 画布不回话、晚到、给了不走：1.5 秒后说清楚、直接补上，不把人卡在空白里
const test = require('node:test'), assert = require('node:assert'), path = require('node:path')
const { world, NONE } = require('../../run-open/test/kit/mount.js'), { RUN, reply } = require('../demo.js')
const DIR = path.join(__dirname, '..')
const wire = (how) => (c) => {
  const make = c.createSelectorQuery
  c.createSelectorQuery = () => {
    const q = make(), exec = q.exec, fields = q.fields; let cv = false
    q.fields = (f) => { cv = cv || !!f.node; return fields(f) }
    q.exec = (f) => { if (how === 'mute' || (cv && how === 'mute-cv')) return q; if (cv && how === 'late') { exec((r) => setTimeout(() => f(r), 1800)); return q } return exec((r) => { if (cv && how === 'dead') r[0].node.requestAnimationFrame = () => 7; f(r) }) }
    return q
  }
}
for (const how of ['mute', 'mute-cv', 'late', 'dead']) for (const reduced of [false, true]) test('恢复球画布 ' + how + (reduced ? '（减弱动态）' : '') + '：1.5 秒后补上，只报一次，收干净', async () => {
  // mount 装好以后才给 createSelectorQuery，这里在它给的那一刻包一层
  const w = world({ wire: (c) => { let q = null; Object.defineProperty(c, 'createSelectorQuery', { get: () => q, set: (v) => { const k = { createSelectorQuery: v }; wire(how)(k); q = k.createSelectorQuery } }) } })
  try {
    const m = w.mount(DIR, { show: true, run: RUN.hp, reduced }); await w.T.go(1400); assert.equal(m.of('act').length, 0)
    await w.T.go(3000); assert.equal(m.of('act')[0].payload.ball, 2); assert.deepEqual(m.of('act').map((a) => a.type), ['heal']); assert.equal(m.data.vis, true)
    await w.T.go(1000); m.set({ run: reply(RUN.hp, m.of('act')[0].payload) }); await w.T.go(2600)
    assert.equal(m.of('done').length, 1); assert.equal(m.of('act').length, 1); assert.deepEqual(w.left(), NONE); m.detach(); assert.deepEqual(w.left(), NONE)
  } finally { w.end() }
})
