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
function writeAt({ fire, page }, key, cursor = 2) {
  const data = { blockkey: key, index: key.charCodeAt(0) - 97 }
  const prefix = key === 'a' ? '' : page.data.zw
  const detail = { value: prefix + key.repeat(6), cursor: prefix.length + cursor }
  fire('bindfocus="onStoryTextFocus"', data, {}, 'focus')
  fire('bindinput="onStoryTextInput"', data, detail, 'input')
  return () => fire('bindblur="onStoryTextBlur"', data, detail, 'blur')
}

test('第二段先获得焦点，第一段迟到的失焦不能把分割线插回第一段', t => {
  const d = editor(t)
  const old = writeAt(d, 'a')
  writeAt(d, 'b')
  old()
  d.fire('catchtap="onStoryAdd"', { kind: 'divider' })
  assert.deepEqual(d.chapter().blocks.slice(0, 4).map(b => b.content || b.type), ['aaaaaa', 'bb', 'divider', 'bbbb'])
})

test('加玩法后返回，下一次插入仍在原光标', t => {
  const d = editor(t)
  writeAt(d, 'b')()
  d.fire('catchtap="onStoryAdd"', { kind: 'game' })
  assert.equal(d.page.data.popChapterNodes, true)
  assert.equal(d.page.data.nodeSheetView, 'games')
  d.fire('bind:afterleave="onNativeBackGuard"', {}, {}, 'afterleave')
  assert.equal(d.page.data.storyEditor.show, true)
  assert.equal(d.page.data.popChapterNodes, false)
  d.fire('catchtap="onStoryAdd"', { kind: 'divider' })
  assert.deepEqual(d.chapter().blocks.slice(0, 4).map(b => b.content || b.type), ['aaaaaa', 'bb', 'divider', 'bbbb'])
})

test('撤销插入后在同一个段落、同一个字后接着插入', t => {
  const d = editor(t)
  writeAt(d, 'b')()
  d.fire('catchtap="onStoryAdd"', { kind: 'divider' })
  d.fire('bindtap="undoStoryStep"')
  assert.equal(d.chapter().blocks[1].content, 'bbbbbb')
  assert.equal(d.page.data.storyEditor.focusBlockKey, 'b')
  assert.equal(d.page.data.storyEditor.focusCursor, 2)
  d.fire('catchtap="onStoryAdd"', { kind: 'divider' })
  assert.deepEqual(d.chapter().blocks.slice(0, 4).map(b => b.content || b.type), ['aaaaaa', 'bb', 'divider', 'bbbb'])
})

test('键盘遮挡单行才滚，切段后迟到的测量不滚旧段', t => {
  const d = editor(t)
  const { page, fire } = d
  const queries = []
  wx.getWindowInfo = () => ({ windowHeight: 700 })
  wx.createSelectorQuery = () => ({
    select(sel) { this.sel = sel; return this }, boundingClientRect() { return this },
    exec(cb) { queries.push({ sel: this.sel, cb }) },
  })
  fire('bindscroll="onStoryScroll"', {}, { scrollTop: 210 }, 'scroll')
  const focus = blockkey => fire('bindfocus="onStoryTextFocus"', { blockkey }, {}, 'focus')
  focus('a')
  fire('bindkeyboardheightchange="onStoryKeyboard"', { blockkey: 'a' }, { height: 300 }, 'keyboardheightchange')
  focus('b')
  const rect = bottom => [{ top: bottom - 32, bottom, height: 32 }]
  assert.equal(queries.length, 2)
  assert.equal(queries[0].sel, '#sb-a')
  queries[0].cb(rect(530))
  queries[1].cb(rect(380))
  assert.equal(page.data.storyScrollTop, 0)
  focus('c')
  queries.at(-1).cb(rect(470))
  assert.ok(page.data.storyScrollTop >= 280 && page.data.storyScrollTop <= 300)
})

for (const style of ['STARDUST', 'PAPER', 'SURVIVAL', 'CYBER']) test(style + ' 单章预览返回不离开当前滚动段', t => {
  const { page, fire, chapter } = editor(t)
  page.data.formData.look = { style }
  let data, position = 281, navigations = 0
  const set = page.setData
  page.setData = (patch, done) => {
    if ('storyScrollTop' in patch) position = patch.storyScrollTop
    set.call(page, patch, done)
  }
  fire('bindscroll="onStoryScroll"', {}, { scrollTop: position }, 'scroll')
  wx.navigateTo = options => {
    navigations++
    assert.equal(options.url, '/pages/play/index?preview=1')
    page.onHide()
    options.success({ eventChannel: { emit(name, value) { assert.equal(name, 'storyChapter'); data = value } } })
    options.complete()
  }
  fire('bindtap="previewStoryChapter"')
  assert.equal(navigations, 1)
  assert.equal(data.look.style, style)
  assert.ok(data.chapters[0].blocks.some(b => b.content === 'cccccc'))
  page.onShow()
  assert.equal(page.data.storyEditor.show, true)
  assert.equal(chapter().blocks[2].content, 'cccccc')
  assert.equal(position, 281)
  assert.equal(page._storyScrollNow, 281)
  assert.match(xml, /story-editor__scroll[^>]*scroll-top="{{storyScrollTop}}"/)
})

test('玩法选择器确认一次，插入光标处且不重置滚动', t => {
  const d = editor(t)
  const { page, fire, chapter } = d
  fire('bindscroll="onStoryScroll"', {}, { scrollTop: 137 }, 'scroll')
  writeAt(d, 'b')()
  fire('catchtap="onStoryAdd"', { kind: 'node' })
  fire('catchtap="onStoryAdd"', { kind: 'node' })
  const row = { id: 601, title: '合成任务', validationMethod: 1, advancedConfigJson: '{}', status: 1, draftStatus: 1 }
  for (const r of requests.splice(0)) {
    r.success({ code: 200, data: { rows: r.url.endsWith('/my-list') ? [row] : [], total: 0 } })
  }
  fire('data-source="mine"', { id: row.id, source: 'mine' })
  fire('bindtap="confirmTemp"')
  assert.equal(chapter().nodes.length, 1)
  assert.deepEqual(chapter().blocks.slice(0, 4).map(b => b.content || b.type), ['aaaaaa', 'bb', 'node', 'bbbb'])
  assert.equal(page._storyScrollNow, 137)
})

test('长段开头仍可见时不能为露出段尾跳过整屏', t => {
  const { page, fire } = editor(t)
  wx.getWindowInfo = () => ({ windowHeight: 700 })
  wx.createSelectorQuery = () => ({
    select() { return this }, boundingClientRect() { return this },
    exec(cb) { cb([{ top: 160, bottom: 1640, height: 1480 }]) },
  })
  fire('bindfocus="onStoryTextFocus"', { blockkey: 'b' }, { height: 300 }, 'focus')
  assert.equal(page.data.storyScrollTop, 0)
})
