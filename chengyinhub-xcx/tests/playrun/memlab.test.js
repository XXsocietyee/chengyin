'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { shell } = require('../../pages/playrun/components/run-duel/test/shell')
const { createSheets } = require('../../pages/playrun/components/run-pet/sheets')
const { create } = require('../../pages/playrun/components/run-ground/ground')
function cold(v) {
  global.wx = { getStorageSync: k => k === 'cy_t9' ? v : '' }
  delete require.cache[require.resolve('../../utils/t9')]
  const lab = require('../../utils/t9')
  assert.equal(lab.read(), v || 'D')
  return lab
}
for (const group of ['D','E','F','G','H']) test('T9 ' + group + ' 开场能停稳', async () => {
  cold(group)
  const s = shell({ name: 'first-win', props: { look: 'cyber' } })
  try {
    assert.equal(await s.until('wait'), 'wait')
    await s.go(10000)
    assert.equal(!!s.c._s.scene.gl, group !== 'E')
    assert.equal(s.cvs.length === 0, group === 'E')
    if (group === 'H') assert.deepEqual(s.c.data.art2, [])
    s.detach()
    await s.go(1600)
    assert.equal(s.left(), 0)
  } finally { s.w.end() }
})
test('F 禁止帧图，G 禁止地面，H 不开 ready', () => {
  cold('F')
  const s = createSheets({ resolve: assert.fail, loader: assert.fail })
  s.keep(['idle','walk'])
  assert.ok(s.failed('idle'))
  s.clear()
  cold('G')
  const ground = create(assert.fail)
  ground.prepare()
  assert.ok(ground.work())
  ground.paintGround()
  ground.free()
  cold('H')
  let spec
  global.Component = d => { spec = d }
  require('../../pages/playrun/components/run-stage/index')
  const host = { _live: true }
  spec.methods._warm.call(host)
  assert.ok(!host._dice)
})
test('空白页使用独立渲染器，同一存储键切换，缺省完整对照', () => {
  const lab = cold('')
  let dest, value
  wx.setStorageSync = (k,v) => { assert.equal(k, 'cy_t9'); value = v }
  wx.getStorageSync = () => value
  wx.showToast = () => {}
  wx.navigateTo = o => { dest = o.url }
  for (let i = 0; i < 5; i++) {
    wx.showActionSheet = o => o.success({ tapIndex: i })
    lab.choose({ setData: d => assert.equal(d.t9, 'DEFGH'[i]) })
  }
  for (const [i,renderer] of ['skyline','webview'].entries()) {
    wx.showActionSheet = o => o.success({ tapIndex: o.itemList.length === 2 ? i : 5 })
    lab.choose()
    assert.ok(require('../../app.json').pages.includes(dest.slice(1)))
    assert.equal(require('../..' + dest + '.json').renderer, renderer)
  }
})
