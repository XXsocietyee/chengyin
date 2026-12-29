'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { queryObjects } = require('node:v8')
const RT = require('../m7-a/runtime.js')
const cover = require('../../../pages/play/utils/dice-cover.js')
const xml = require('node:fs').readFileSync(require.resolve('../../../pages/play/index.wxml'), 'utf8')
const act = xml.match(/<story-pic [^>]*sp-cover[^>]*bind:act="(\w+)"/)[1]
let def
global.Component = d => { def = d }
global.wx = { getWindowInfo: () => ({ windowHeight: 800 }) }
require('../../../pages/playkit/components/story-pic/index.js')

function mount(pending, Marker) {
  const W = wx.worklet = RT.worklet(), eyes = [], styles = new Set(), motions = new Set()
  const query = () => ({
    select() { return this }, fields() { return this }, boundingClientRect() { return this },
    exec(fn) { pending.push(fn) },
  })
  const page = Object.assign(cover.methods(), {
    _skyTop: W.shared(0), selectComponent: () => c, createSelectorQuery: query,
  })
  const c = RT.make(def, {
    renderer: 'skyline', id: 'sp-cover',
    onEvent(name, detail) { if (name === 'act') page[act]({ currentTarget: { id: 'sp-cover', dataset: { i: 0 } }, detail }) },
    host: {
      createSelectorQuery: query,
      createIntersectionObserver() {
        return { relativeToViewport() { return this }, observe(s, f) { eyes.push(v => f({ intersectionRatio: v })) }, disconnect() {} }
      },
      applyAnimatedStyle(s, f, opts, cb) { styles.add(s); cb({ styleId: s }) },
      clearAnimatedStyle(s, ids) { ids.forEach(id => styles.delete(id)) },
    },
  })
  if (Marker) c.marker = new Marker()
  c.set({ show: true, data: { id: '1-cover', src: 'a.jpg' }, look: 'paper' })
  c.attach()
  eyes[0](1)
  assert.equal(pending.length, 2)
  return { c, eyes, styles, motions }
}

function deliver(pending) {
  const [scroll, image] = pending.splice(0)
  image([{ top: 260, height: 280 }])
  scroll([{ top: 0, height: 800, scrollTop: 0 }])
}

test('章顶图离开预加载区，迟到的量框不能重挂样式，回到屏上照常挂', () => {
  const pending = [], { c, eyes, styles } = mount(pending)
  try {
    eyes[0](0)
    deliver(pending)
    assert.equal(styles.size, 0)
    eyes[0](1)
    deliver(pending)
    assert.ok(styles.size > 0)
  } finally { c.detach() }
  assert.equal(styles.size, 0)
})

test('章顶图卸载后，滚动区和图片两条未回的查询都不留住组件', async () => {
  class Picture {}
  const pending = []
  mount(pending, Picture).c.detach()
  await new Promise(resolve => setImmediate(resolve))
  const held = queryObjects(Picture)
  deliver(pending)
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(queryObjects(Picture), 0)
  assert.equal(held, 0)
})

test('章顶图正在强制揭满时退出，停掉对应共享变量上的动画', () => {
  const pending = [], { c, eyes, motions } = mount(pending)
  deliver(pending)
  const W = wx.worklet, progress = c._g.p
  W.timing = v => { motions.add(progress); return v }
  W.cancelAnimation = value => motions.delete(value)
  eyes[1](1)
  assert.ok(motions.has(progress))
  c.detach()
  assert.equal(motions.size, 0)
})
