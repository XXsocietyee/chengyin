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

test('通关勋章屏:勋章堆不接拖动,两侧上一枚 / 下一枚按钮;没落定时先落定', () => {
  const wxml = read('pages/play/components/medal-screen/index.wxml')
  assert.doesNotMatch(wxml, /class="mstack"[^>]*bindtouch/, '勋章堆不再接滑动')
  assert.match(wxml, /bindtap="onPrev" aria-role="button" aria-label="上一枚"/)
  assert.match(wxml, /bindtap="onNext" aria-role="button" aria-label="下一枚"/)
  const vm = mountComponent('pages/play/components/medal-screen/index.js', { on: true, stats: [] })
  vm._order = [0, 1, 2]
  vm.onNext(); assert.deepEqual(vm.data.order, [1, 2, 0])
  vm.onPrev(); vm.onPrev(); assert.deepEqual(vm.data.order, [2, 0, 1])
  vm.data.on = false
  vm.onNext()
  assert.equal(vm.data.on, true, '没落定时点按钮 = 落定,不切')
  assert.deepEqual(vm.data.order, [2, 0, 1])
})

test('种类角标:正式全部 kit.type 都归到原型六类之一,qa 拍照模式归挑战', () => {
  const { KIND_OF_TYPE, kindOf } = require('../../pages/playkit/utils/kit-kind.js')
  const src = read('pages/playkit/components/playkit/index.js')
  const list = src.slice(src.indexOf('const KIT_TYPES = ['), src.indexOf('];', src.indexOf('const KIT_TYPES = [')))
  const types = [...list.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '').matchAll(/'([a-z0-9]+)'/g)].map((m) => m[1])
  assert.ok(types.length > 30, '读到了 KIT_TYPES')
  for (const t of types) assert.ok(KIND_OF_TYPE[t], t + ' 没有归类')
  assert.equal(kindOf({ type: 'qa', mode: 'shot' }), 'challenge')
  assert.equal(kindOf({ type: 'qa', mode: 'pick' }), 'qa')
  assert.equal(kindOf({ type: 'coinflip' }), 'luck')
  assert.equal(kindOf({ type: 'nope' }), 'play')
})

test('gameskin.wxss:token 从外观变量派生、六枚角标齐全、不新增 @keyframes,只由台面引入', () => {
  const css = read('pages/playkit/style/gameskin.wxss')
  for (const k of ['qa', 'reason', 'play', 'challenge', 'luck', 'scan']) assert.match(css, new RegExp('\\.gk-badge--' + k + ' \\.gk-badge__i \\{ -webkit-mask-image: url\\("data:image/svg\\+xml,'))
  assert.match(css, /--gk-hi: var\(--lk-a, var\(--accent\)\)/)
  assert.doesNotMatch(css.replace(/\/\*[\s\S]*?\*\//g, ''), /@keyframes|transition:\s*all/)
  assert.ok(Buffer.byteLength(css) < 7000, 'gameskin 控制在 7 KB 内')
  const stage = read('pages/playkit/components/play-stage/index.wxss')
  assert.match(stage, /@import "\/pages\/playkit\/style\/gameskin\.wxss";/)
  const wxml = read('pages/playkit/components/play-stage/index.wxml')
  assert.match(wxml, /class="st st-tapsurface gk-skin /)
  assert.match(wxml, /gk-badge gk-badge--\{\{kind\}\} \{\{verdict === 'win' \|\| doneTap \? 'gk-badge--done' : ''\}\}/)
})

test('背包道具预渲染图:按名字认原型五件,商家配了图就不用;宠物按主题选装扮', () => {
  const { itemArtFor, petArtFor, BASE } = require('../../pages/play/utils/item-art.js')
  assert.equal(itemArtFor('桂花糕'), BASE + 'items/cake.png')
  assert.equal(itemArtFor('一杯凉茶'), BASE + 'items/tea.png')
  assert.equal(itemArtFor('护身符'), BASE + 'items/charm.png')
  assert.equal(itemArtFor('创可贴'), BASE + 'items/plaster.png')
  assert.equal(itemArtFor('旧车票'), BASE + 'items/ticket.png')
  assert.equal(itemArtFor('黄铜钥匙'), '')
  assert.equal(petArtFor(9913301, 'happy'), BASE + 'pet/postman-happy.png')
  assert.equal(petArtFor(1), BASE + 'pet/cat-idle.png')
  for (const f of ['cake', 'tea', 'charm', 'plaster', 'ticket']) assert.ok(fs.existsSync(path.join(ROOT, '..', 'assets/xfer-20261207/items', f + '.png')), f + ' 源图在仓里待上传')
  const manifest = JSON.parse(read('../docs/handoff/xfer-20261207-oss-manifest.json'))
  assert.ok(manifest.files.some((m) => m.key === 'upload/xfer-20261207/items/cake.png'), 'OSS 清单登记了')
  const bag = read('pages/play/utils/theme-backpack.js')
  assert.match(bag, /art: i\.image \? '' : itemArtFor\(/)
  const wxml = read('pages/play/theme-backpack.wxml')
  assert.match(wxml, /wx:elif="\{\{item\.art\}\}" class="tb-item__art" src="\{\{item\.art\}\}" mode="aspectFit" data-i="\{\{index\}\}" binderror="onThemeItemArtError"/)
})
