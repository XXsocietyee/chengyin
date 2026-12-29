'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const RT = require('../m7-a/runtime.js')
const cover = require('../../../pages/play/utils/dice-cover.js')
const tpl = fs.readFileSync(require.resolve('../../../pages/play/index.wxml'), 'utf8')
const act = tpl.match(/<story-pic [^>]*sp-cover[^>]*bind:act="(\w+)"/)[1]
let def
global.Component = d => { def = d }
global.wx = { getWindowInfo: () => ({ windowHeight: 800 }) }
require('../../../pages/playkit/components/story-pic/index.js')

const query = box => () => ({
  select() { return this }, fields() { return this }, boundingClientRect() { return this }, exec(fn) { fn([box]) },
})

for (const mode of ['webview', 'skyline', 'late']) test(mode + ' 章顶图在视口内退出，撤掉滚动动画和页面对图片组件的引用', () => {
  const live = new Set(), wait = [], W = wx.worklet = RT.worklet()
  let near
  const host = Object.assign(cover.methods(), {
    _skyTop: W.shared(0), selectComponent: () => c,
    createSelectorQuery: query({ top: 0, height: 800, scrollTop: 0 }),
    animate(sel) { live.add(sel) }, clearAnimation(sel) { assert.ok(live.delete(sel)) },
  })
  const c = RT.make(def, {
    renderer: mode === 'webview' ? mode : 'skyline', id: 'sp-cover',
    onEvent(name, detail) { if (name === 'act') host[act]({ currentTarget: { id: 'sp-cover', dataset: { i: 0 } }, detail }) },
    host: {
      createSelectorQuery: query({ top: 220, height: 290 }),
      createIntersectionObserver() { return { relativeToViewport() { return this }, observe(sel, f) { near = f }, disconnect() {} } },
      applyAnimatedStyle(sel, up, o, cb) {
        const styleId = wait.length + 1
        live.add(styleId)
        if (mode === 'late') wait.push(() => cb({ styleId }))
        else cb({ styleId })
      },
      clearAnimatedStyle(sel, ids) { ids.forEach(id => assert.ok(live.delete(id))) },
    },
  })
  c.set({ show: true, data: { id: '1-cover', src: 'a.jpg', seen: true }, look: 'paper' })
  c.attach()
  near({ intersectionRatio: 1 })
  if (mode === 'late') {
    near({ intersectionRatio: 0 })
    near({ intersectionRatio: 1 })
    wait[1]()
  }
  assert.equal(live.size, mode === 'late' ? 2 : 1)
  assert.equal(host._picAll[0], c)
  c.detach()
  if (mode === 'late') wait[0]()
  assert.equal(live.size, 0)
  assert.equal(host._picAll.length, 0)
  assert.equal(c._top, null)
})
