'use strict'
// 照真机：App() 把挂上去的函数包一层（bound），函数身上的 tap、back 没了。真的 start-wait 要照样发得出 start、照样扣得住
const test = require('node:test'), assert = require('node:assert/strict'), wait = (n) => new Promise((ok) => setTimeout(ok, n))
for (const off of ['', 'mute,drain']) test(`diceOff「${off}」：点下去 start 发出去，回来往下走；问位置的${off ? '扣住，过后都回' : '照常'}`, async () => {
  const Q = require.resolve('../../utils/qm.js'), W = require.resolve('../../pages/play/utils/start-wait.js'); [Q, W].forEach((f) => delete require.cache[f])
  const g = { diceOff: off }, qm = require(Q), app = { globalData: g, qm: qm.bind({}) }; assert.equal(app.qm.tap, undefined); global.getApp = () => app; global.wx = { vibrateShort() {}, showToast() {}, nextTick: (f) => f() }
  const mod = require(W), M = mod.methods || mod, sent = []; let opened = 0, gone = 0
  const page = Object.assign({ data: { dice: { on: true }, sky: true, chapter: { id: 1 }, sheet: {}, kitStart: {}, advancedPlay: {} }, setData(p, cb) { Object.keys(p).forEach((k) => { if (!k.includes('.')) this.data[k] = p[k] }); if (cb) cb() }, _advancedGameComponent: () => ({ open: () => { opened += 1; return wait(40).then(() => ({})) } }), _diceSet() {}, createSelectorQuery() { const q = {}; q.select = () => q; q.boundingClientRect = () => q; q.exec = (cb) => { sent.push(1); setTimeout(() => cb([1]), 1) }; return q } }, M)
  assert.equal(page._startWait({ nodeId: 7, hasAdvanced: true }, () => { gone += 1 }), true); assert.equal(opened, 1, 'start 没发出去')
  let back = 0; app.qm(page).select('a').boundingClientRect().exec(() => { back += 1 }); assert.equal(sent.length, off ? 0 : 1); await wait(500); assert.equal(gone, 1, '回来没往下走')
  if (off) assert.equal(sent.length, 0, '没扣住'); await wait(700); assert.equal(back, 1); assert.equal((g.qm || []).length, off ? 1 : 0); if (off) assert.ok(g.qm[0].back > 0)
})
