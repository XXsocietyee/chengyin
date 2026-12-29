'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { createRequire } = require('node:module')
const source = require.resolve('../../pages/play/utils/play-hud-overlays')
const read = file => fs.readFileSync(file, 'utf8')

test('角色卡与申诉校验跟着原有动作走，进场联络信息仍可同步读取', () => {
  assert.equal(require(source).contact({ phone: ' 123 ' }).phone, '123')
  const actions = require('../../subpackagePass/play/utils/play-hud-overlays-acts')
  for (const name of ['charView', 'protoChar', 'protoRadar', 'radarUri', 'reasonError']) {
    assert.equal(typeof actions[name], 'function', name)
    assert.ok(!read(source).includes('function ' + name + '('), name)
  }
})

test('初始化桩不额外取包，点击失败后再点复用顶栏数据，重开不再取包', async t => {
  const own = createRequire(source)
  const requests = []
  const load = id => own(id)
  load.async = async id => {
    requests.push(id)
    if (requests.length === 1) throw Error('断网')
    return own(id)
  }
  const mod = { exports: {} }
  new Function('require', 'module', 'exports', read(source))(load, mod, mod.exports)
  const hud = mod.exports
  const page = Object.assign({
    data: { ...hud.data, hudChar: { state: 'ok' }, topicName: ' 示例' },
    _hudCard: { attributes: [{ stateKey: 'hp', label: '生命', percent: 60, value: 3, max: 5 }] },
    _isPlayAccountCurrent: () => true,
    setData(patch) { Object.assign(this.data, patch) }
  }, hud.methods(assert.fail))
  const before = global.wx
  t.after(() => { global.wx = before })
  global.wx = { showToast() {} }
  const tools = read(own.resolve('../play-tools.wxml'))
  const tap = tools.match(/bindtap="(\w+)" aria-role="button" aria-label="我的角色"/)[1]
  assert.match(read(own.resolve('../play-overlays.wxml')), /wx:for="{{charOv\.view\.pop\.bars}}"/)
  await Promise.resolve()
  assert.deepEqual(requests, [])
  assert.equal(await page[tap](), false)
  assert.equal(page.data.charOv.show, false)
  await page[tap]()
  assert.equal(page.data.charOv.show, true)
  assert.equal(page.data.charOv.view.pop.bars[0].v, 3)
  assert.equal(page.data.charOv.view.ava, '示')
  page.closeCharOverlay()
  page[tap]()
  assert.equal(page.data.charOv.state, 'ok')
  assert.deepEqual(requests, Array(2).fill('../../../subpackagePass/play/utils/play-hud-overlays-acts.js'))
})
