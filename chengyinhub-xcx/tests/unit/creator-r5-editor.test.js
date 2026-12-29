'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const xml = require('node:fs').readFileSync(require.resolve('../../pages/publish/fabu/index.wxml'), 'utf8')
const sd = require('../../pages/publish/utils/wxs/story-drag.wxs')
let definition
global.Page = page => { definition = page }
const requests = []
const app = { globalData: {}, getUserID: () => 7, getAuthorization: () => '合成', sendRequest(r) { requests.push(r) } }
global.getApp = () => app
global.wx = { getStorageSync() {}, setStorageSync() {}, showToast() {}, nextTick: fn => fn(),
  getSystemInfoSync: () => ({ windowWidth: 320 }) }
require('../../pages/publish/fabu/index.js')

function editor(t) {
  requests.length = 0
  delete wx.createSelectorQuery
  const page = {
    ...definition, data: structuredClone(definition.data),
    setData(patch, done) {
      for (const [key, value] of Object.entries(patch)) {
        const path = key.replace(/\[(\d+)\]/g, '.$1').split('.')
        const last = path.pop()
        path.reduce((p, k) => p[k] ??= {}, this.data)[last] = value
      }
      done?.call(this)
    },
  }
  t.after(() => clearTimeout(page._storyUndoTimer))
  function fire(selector, dataset = {}, detail = {}, event = 'tap') {
    const tag = xml.match(/<[\w-]+\s(?:[^">]|"[^"]*")*>/g).find(v => v.includes(selector))
    const handler = tag.match(new RegExp('(?:bind|catch):?' + event + '="(\\w+)"'))[1]
    return page[handler]({ currentTarget: { dataset }, detail })
  }
  Object.assign(page.data.formData, { productType: 1, name: '合成主题', chapters: [] })
  fire('aria-label="添加章节"')
  const chapter = () => page.data.formData.chapters[0]
  chapter().blocks = Array.from('abcdef', key => ({ key, type: 'text', content: key.repeat(6) }))
  return { page, chapter, fire }
}

function drag(t, from = 0, scrollTop = 0) {
  const { page, chapter, fire } = editor(t)
  const order = () => chapter().blocks.map(b => b.key).join('')
  const dataset = { index: from, blockkey: order()[from] }
  const rects = chapter().blocks.map((_, i) => ({ top: 100 + i * 80 - scrollTop, height: 80 }))
  const state = {}, frames = []
  const owner = {
    getState: () => state,
    selectComponent: () => ({ getDataset: () => ({ geo: page.data.storyDrag.geo }) }),
    selectAllComponents: () => rects.map(() => ({ setStyle() {} })),
    callMethod: (name, data) => page[name](data),
    requestAnimationFrame: fn => frames.push(fn),
  }
  let measure
  wx.createSelectorQuery = () => ({
    selectAll() { return this }, select() { return this }, boundingClientRect() { return this },
    scrollOffset() { return this }, exec(fn) { measure = fn },
  })
  const tag = xml.match(/<view[^>]*bindlongpress="onStoryDragArm"[^>]*>/)[0]
  function touch(type, clientY) {
    const method = tag.match(new RegExp(type + '="[^"]*?sd\\.(\\w+)'))[1]
    sd[method]({ type, touches: type === 'touchstart' || type === 'touchmove' ? [{ clientY }] : [], changedTouches: [{ clientY }] }, owner)
  }
  touch('touchstart', rects[from].top + 40)
  fire('bindlongpress="onStoryDragArm"', dataset, { y: rects[from].top + 40 }, 'longpress')
  return { page, order, touch, measure: () => measure([rects, { top: 100, bottom: 420, height: 320 },
    { scrollTop, scrollHeight: 480 }]), drain() {
    for (let i = 0; frames.length && i < 30; i++) frames.shift()()
    assert.equal(frames.length, 0)
  } }
}

for (const action of ['touchcancel', 'hide', 'back']) {
  for (const pending of [false, true]) test('拖动中断不改序、不留拿起状态 ' + action + (pending ? ' 量取中' : ' 移动中'), t => {
    const d = drag(t)
    if (!pending) { d.measure(); d.touch('touchmove', 410) }
    if (action === 'touchcancel') d.touch(action, 410)
    if (action === 'hide') d.page.onHide()
    if (action === 'back') d.page.onNativeBackGuard()
    if (pending) d.measure()
    d.drain()
    assert.equal(d.order(), 'abcdef')
    assert.equal(d.page.data.storyDrag.key, '')
    assert.equal(d.page.data.storyEditor.selectedBlockKey, '')
    assert.equal(d.page.data.storyScrollTop, 0)
    assert.equal(d.page.data.storyUndo.show, false)
    assert.equal(requests.length, 0)
  })
}

test('松手位置跨过最后一个 move 后的分界，按松手点落位', t => {
  const d = drag(t)
  d.measure()
  d.touch('touchmove', 230)
  d.touch('touchend', 310)
  assert.equal(d.order(), 'bcadef')
})

for (const up of [false, true]) test('贴边长按自动滚到' + (up ? '顶' : '底') + '后落位', t => {
  const d = up ? drag(t, 5, 160) : drag(t)
  d.measure()
  d.touch('touchmove', up ? 100 : 420)
  d.drain()
  assert.equal(d.page.data.storyScrollTop, up ? 0 : 160)
  d.touch('touchend', up ? 100 : 420)
  assert.equal(d.order(), up ? 'fabcde' : 'bcdefa')
})

test('不足两帧的末段滚动也到达边界', t => {
  const d = drag(t, 0, 8)
  d.measure()
  d.touch('touchmove', 420)
  d.drain()
  assert.equal(d.page.data.storyScrollTop, 160)
  d.touch('touchend', 420)
  assert.equal(d.order(), 'bcdefa')
})

test('拿起后没有中间移动事件也按松手点落位', t => {
  const d = drag(t)
  d.measure()
  d.touch('touchend', 310)
  assert.equal(d.order(), 'bcadef')
})
