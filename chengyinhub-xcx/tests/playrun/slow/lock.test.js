'use strict'
// 只给真机对照：canvasLock 锁住第 1 档，慢、存过低档、报内存紧都不变小；没锁的照旧降
const test = require('node:test'), assert = require('node:assert/strict'), S = require('../../../utils/canvas-scale.js')
const store = {}, g = {}; global.getApp = () => ({ globalData: g }); global.wx = { getWindowInfo: () => ({ pixelRatio: 2.655 }), getDeviceInfo: () => ({ memorySize: '8192' }), getStorageSync: (k) => store[k] || '', setStorageSync: (k, v) => { store[k] = v } }
const run = () => { const p = S.pace(() => {}); let t = 0; for (let i = 0; i < 400; i += 1) { p.frame(t); t += S.moveScale(407, 888) > 2 ? 26 : 17 } }
test('锁', () => {
  g.canvasLock = true; store.cy_canvas_step = 3; S.forget(); run(); S.tight(); assert.equal(S.moveScale(407, 888), 2.655); assert.equal(store.cy_canvas_step, 3); assert.ok(g.lockHit > 1)
  delete g.canvasLock; delete store.cy_canvas_step; S.forget(); run(); assert.equal(S.moveScale(407, 888), 2); assert.equal(store.cy_canvas_step, 3)
})
