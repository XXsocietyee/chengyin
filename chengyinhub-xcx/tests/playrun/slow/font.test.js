'use strict'
// 只给真机对照：font 不装字体，fontg 只装给眼前这一页；空着照旧 global
const test = require('node:test'), assert = require('node:assert/strict'), g = {}; global.getApp = () => ({ globalData: g })
const { loadFont } = require('../../../pages/playrun/core/assets.js')
const run = async (diceOff, family) => {
  g.diceOff = diceOff; g.offHit = {}; const seen = []
  const api = { downloadFile: (o) => o.success({ statusCode: 200, tempFilePath: 't' }), getFileSystemManager: () => ({ readFile: (o) => o.success({ data: 'd09GMgAA' }) }), loadFontFace: (o) => { seen.push(o.global); o.success() } }
  await loadFont({ family, path: 'a.woff2', api, renderer: 'skyline' }); return seen
}
test('字体开关', async () => {
  const base = await run('', 'A'); assert.ok(base.length); assert.ok(base.every((v) => v === true)); assert.deepEqual(g.offHit, {})
  assert.deepEqual(await run('font', 'B'), []); assert.ok(g.offHit.font >= 1)
  const own = await run('fontg', 'C'); assert.equal(own.length, base.length); assert.ok(own.every((v) => v === false))
})
