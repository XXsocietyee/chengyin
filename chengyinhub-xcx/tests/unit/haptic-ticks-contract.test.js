'use strict'
// 轻触感(2026-12-05,liquid-rebound 原型):只经 utils/motion.js 的 haptic(),light,每个完成的动作一次,
// 减少动态效果不震。cy-switch 保持原生,拨动后一次;cy-btn 成功 morph 亮勾时一次。
const assert = require('node:assert/strict')
const test = require('node:test')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const { createRequire } = require('node:module')
const ROOT = path.resolve(__dirname, '../..')

function load(rel) {
  const file = path.join(ROOT, rel)
  let def
  vm.runInNewContext(fs.readFileSync(file, 'utf8'), { Component: (d) => { def = d }, Behavior: (b) => b,
    require: createRequire(file), console, setTimeout, clearTimeout }, { filename: file })
  return def
}

function withWx(t, storage) {
  const vib = []
  global.wx = { vibrateShort: (o) => vib.push(o.type), getStorageSync: (k) => (storage || {})[k] }
  t.after(() => { delete global.wx })
  return vib
}

test('cy-switch:原生开关拨动后一次轻触感,先同步 _checked 再抛 change', (t) => {
  const vib = withWx(t)
  const def = load('components/cy/switch/index.js')
  const order = []
  const sw = Object.assign({}, def.methods, { data: { _checked: false }, setData(v) { order.push('set'); Object.assign(this.data, v) },
    triggerEvent(name) { order.push(name) } })
  sw.onChange({ detail: { value: true } })
  assert.deepEqual(vib, ['light'])
  assert.deepEqual(order, ['set', 'change'])
  assert.match(fs.readFileSync(path.join(ROOT, 'components/cy/switch/index.wxml'), 'utf8'), /<switch\b/, '开关仍是原生 switch')
})

test('cy-switch:应用设置了减少动态效果就不震', (t) => {
  require('../../utils/motion-preference.js').noteReducedMotionMayChange()
  const vib = withWx(t, { play_reduced_motion: true })
  const pref = require('../../utils/motion-preference.js')
  pref.writeReducedMotion(global.wx, true)
  const def = load('components/cy/switch/index.js')
  const sw = Object.assign({}, def.methods, { data: { _checked: false }, setData(v) { Object.assign(this.data, v) }, triggerEvent() {} })
  sw.onChange({ detail: { value: true } })
  assert.deepEqual(vib, [])
})

test('成功 morph(utils/morph-success.js settle):亮勾时一次轻触感;减动效不进 done 也不震', (t) => {
  const vib = withWx(t)
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const morph = require('../../utils/morph-success.js')
  const vm_ = { data: {}, setData(v) { Object.assign(this.data, v) } }
  morph.settle(vm_, 'done', () => {}, { reduced: false })
  assert.deepEqual(vib, ['light'])
  assert.equal(vm_.data.done, true)
  t.mock.timers.tick(2000)
  morph.settle(vm_, 'done', () => {}, { reduced: true })
  assert.deepEqual(vib, ['light'], '减动效不震')
})

test('触感只经 haptic():这两个组件不裸调 wx.vibrateShort', () => {
  for (const f of ['components/cy/switch/index.js', 'components/cy/btn/index.js', 'utils/morph-success.js', 'components/tabBar/index.js', 'components/cy/post-card/index.js']) {
    assert.doesNotMatch(fs.readFileSync(path.join(ROOT, f), 'utf8'), /wx\.vibrateShort/, f)
  }
})
