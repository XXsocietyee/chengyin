// 2026-12-07 原型 → 正式 · 玩法通道(xfer/games):业主规则「按钮,不要滑动」等新行为的单测。
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.join(__dirname, '..', '..')
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8')

function mountComponent(rel, props = {}) {
  let def
  const prev = global.Component
  global.Component = (d) => { def = d }
  const file = path.join(ROOT, rel)
  delete require.cache[require.resolve(file)]
  try { require(file) } finally { global.Component = prev }
  const data = {}
  for (const [k, v] of Object.entries(def.properties || {})) data[k] = (v && typeof v === 'object' && 'value' in v) ? v.value : undefined
  Object.assign(data, JSON.parse(JSON.stringify(def.data || {})), props)
  const events = []
  const vm = Object.assign({ data, def, events }, def.methods || {})
  vm.setData = (patch) => { for (const [k, v] of Object.entries(patch)) vm.data[k] = v }
  vm.triggerEvent = (name, detail) => events.push({ name, detail })
  vm.selectComponent = () => null
  return vm
}

test('完成页勋章堆:没有拖动手势,上一枚 / 下一枚按钮轮转', () => {
  const wxml = read('pages/play/components/finish-medals/index.wxml')
  assert.doesNotMatch(wxml, /bindtouchmove|catchtouchmove|bindtouchstart/, '勋章堆不再接滑动')
  assert.match(wxml, /bindtap="onPrev"[^>]*aria-label="上一枚"/)
  assert.match(wxml, /bindtap="onNext"[^>]*aria-label="下一枚"/)
  const vm = mountComponent('pages/play/components/finish-medals/index.js')
  vm.def.observers.items.call(vm, [{ key: 'a' }, { key: 'b' }, { key: 'c' }])
  assert.deepEqual(vm.data.order, [0, 1, 2])
  vm.onNext(); assert.deepEqual(vm.data.order, [1, 2, 0])
  vm.onPrev(); assert.deepEqual(vm.data.order, [0, 1, 2])
  vm.onPrev(); assert.deepEqual(vm.data.order, [2, 0, 1])
  assert.match(vm.data.poses[2], /z-index:4/)
})
