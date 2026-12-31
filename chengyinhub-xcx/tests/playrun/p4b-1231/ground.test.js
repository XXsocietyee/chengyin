'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const fs = require('node:fs')
const { createEnv } = require('../pet/lib/host')
const { createScene } = require('../../../pages/playrun/components/run-ground/scene')
const { SETS, wet } = require('../../../pages/playrun/components/scene-pic/scene')
const root = path.resolve(__dirname, '../../..')

for (const look of Object.keys(SETS)) test(look + ' 掷骰只加载本场景存在的湿地贴图', () => {
  const env = createEnv({ root })
  const make = (width, height) => env.wx.createOffscreenCanvas({ type: '2d', width, height })
  const requests = []
  const load = () => ({ set src(v) { if (v) requests.push(v) } })
  // 宠物图尚未到达时，地面仍须独立画出。
  const sheets = () => ({ get: () => null, ready: () => false, failed: () => false, clear() {}, warm() {}, keep() {}, on: () => () => {} })
  const scene = createScene({ make, load, sheets, W: 366, H: 814, pet: 'peng', mode: 'duel', look, pal: 'default', onView() {}, emit() {} })
  try {
    scene.dice([{ x: 183, y: 630, cy: 580, r: 50, up: 0, lit: .7, main: true, ink: [9, 9, 9], c: [255, 160, 60], q: [0, 0, 0, 1], n: 11, t: 11 }])
    scene.frame()
    scene.paint(make(366, 814).getContext('2d'))
    assert.deepEqual(requests, SETS[look].wet ? [wet(look)] : [])
    for (const file of requests) assert.ok(fs.existsSync(path.join(root, file)))
  } finally { scene.stop() }
})
