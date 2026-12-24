'use strict'
// 老卡不出以后没地方看的那一句：到站被拦、作者给了替代站的，再点这一站时用现有弹窗问「改去」
const test = require('node:test'), assert = require('node:assert/strict'), { open, clean, sleep } = require('../story-in/kit.js')
const begin = async (t, yes) => { const seen = [], w = await open({ sky: true, say: (m) => { if (/未记录/.test(m.title)) { seen.push([m.title, m.content, m.confirmText, m.cancelText]); return yes } return true } }); t.after(() => w.close()); await w.opening(); await w.ready(1); w.page.setData({ arrivalGuard: { nodeId: '9001', message: '还没到这一站附近', appealable: false, fallbacks: [{ nodeId: '9002', name: '第2站' }] } }); return { w, seen } }
test('点「改去」：去的是那一站；站点卡一次不出', async (t) => {
  const { w, seen } = await begin(t, true), to = []; w.page.openArrivalFallback = (e) => to.push(e.currentTarget.dataset.nodeid); w.end(); await w.until(() => to.length, '改去'); assert.deepEqual(to, ['9002']); assert.deepEqual(seen, [['本次到达未记录', '还没到这一站附近', '改去「第2站」', '我已到达']]); assert.equal(w.cards, 0)
})
test('不改去：照旧开这一站', async (t) => { const { w, seen } = await begin(t, false); await w.watch(() => w.end(), w.can, '题'); clean(assert, w); assert.equal(seen.length, 1) })
test('替代站已经做完、没有替代站：不问', async (t) => {
  const { w, seen } = await begin(t, true); w.page.setData({ nodes: w.page.data.nodes.map((n) => (n.nodeId === 9002 ? Object.assign({}, n, { done: true }) : n)) }); await w.watch(() => w.page.openSheet(w.node(1)), w.can, '题'); await sleep(20); assert.equal(seen.length, 0)
})
