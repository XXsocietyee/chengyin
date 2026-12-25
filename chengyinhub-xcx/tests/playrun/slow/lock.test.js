'use strict'
// 只给真机对照：canvasLock 锁在哪一档就一直是哪一档，慢、存过别的档、报内存紧都不变；中途才设也马上算；没锁的照旧降
const test = require('node:test'), assert = require('node:assert/strict'), S = require('../../../utils/canvas-scale.js')
const store = {}, g = {}; global.getApp = () => ({ globalData: g }); global.wx = { getWindowInfo: () => ({ pixelRatio: 2.655 }), getDeviceInfo: () => ({ memorySize: '8192' }), getStorageSync: (k) => store[k] || '', setStorageSync: (k, v) => { store[k] = v } }
const run = (dead) => { const p = S.pace(() => { if (dead) assert.fail('不该换') }); let t = 0; for (let i = 0; i < 400; i += 1) { p.frame(t); t += S.moveScale(407, 888) > 2 || dead ? 26 : 17 } }
test('锁', () => {
  for (const [n, k] of [[1, 2.655], [2, 2.4], [3, 2]]) { S.forget(); delete g.canvasLock; store.cy_canvas_step = 4 - n; S.moveScale(407, 888); g.canvasLock = n; run(true); S.tight(); assert.equal(S.moveScale(407, 888), k); assert.equal(store.cy_canvas_step, 4 - n) }
  delete g.canvasLock; delete store.cy_canvas_step; S.forget(); run(); assert.equal(S.moveScale(407, 888), 2); assert.equal(store.cy_canvas_step, 3)
})
