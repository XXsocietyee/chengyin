'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const xml = require('node:fs').readFileSync(require.resolve('../../pages/publish/fabu/index.wxml'), 'utf8')
const sd = require('../../pages/publish/utils/wxs/story-drag.wxs')
let definition
global.Page = page => { definition = page }
const requests = []
const app = { globalData: {}, getImgUrl: url => url, getUserID: () => 7, getAuthorization: () => '合成', sendRequest(r) { requests.push(r) } }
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
function local(t) {
  const store = new Map()
  Object.assign(wx, {
    getStorageSync: k => structuredClone(store.get(k)),
    setStorageSync: (k, v) => store.set(k, structuredClone(v)),
    removeStorageSync: k => store.delete(k), showLoading() {}, hideLoading() {},
  })
  const d = editor(t)
  Object.assign(d.page.data, { draftUuid: 'r5', draftMemberId: 7 })
  d.page._draftAutosaveReady = true
  const set = d.page.setData
  let defer = false
  d.page.setData = (patch, done) => set.call(d.page, patch, defer ? null : done)
  d.page._installDraftAutosave()
  t.after(() => d.page._cancelDraftPersist())
  const reload = () => {
    d.page.onHide()
    d.page.onUnload()
    const next = editor(t)
    assert.equal(next.page._bootstrapNewLocalDraft({ draftUuid: 'r5' }), true)
    next.page.openStoryEditor({ currentTarget: { dataset: { index: 0 } } })
    return next
  }
  return { ...d, reload, pause() { defer = true } }
}

const gear = d => d.fire('aria-label="章节设置"', { index: 0 })
const nameChapter = (d, value) => d.fire('bindinput="onChapterNameInputChange"', {}, { value }, 'input')
const finish = d => d.fire('accessibility-label="完成章节设置"')

test('最后一次输入的视图回调尚未执行就退到后台，重开读到最后一字', t => {
  const d = local(t)
  d.fire('data-cap="open"', { cap: 'open' }, { value: '第一行' }, 'input')
  d.pause()
  d.fire('bindinput="onStoryTextInput"', { index: 0, blockkey: 'a' }, { value: '最后一字', cursor: 4 }, 'input')
  assert.equal(d.chapter().blocks[0].content, '最后一字')
  const next = d.reload()
  assert.equal(next.page.data.storyCaps.open, '第一行')
  assert.equal(next.chapter().blocks[0].content, '最后一字')
})

test('章节设置连点完成只落一次，保留章名和撤销栈', t => {
  const d = local(t)
  gear(d)
  nameChapter(d, '合成章名')
  const depth = d.page._undoStack?.length || 0
  finish(d)
  finish(d)
  assert.equal(d.page._undoStack.length, depth + 1)
  assert.equal(d.chapter().name, '合成章名')
  assert.equal(d.page.data.popChapter, false)
  assert.equal(d.page.data.storyEditor.show, true)
  assert.equal(d.reload().chapter().name, '合成章名')
})

for (const value of ['   ', '长'.repeat(31)]) test('章节名称必填并与故事流的 30 字一致 ' + value.length, t => {
  const d = editor(t)
  const old = d.chapter().name
  gear(d)
  nameChapter(d, value)
  finish(d)
  assert.equal(d.page.data.popChapter, true)
  assert.equal(d.chapter().name, old)
  nameChapter(d, '名'.repeat(30))
  finish(d)
  assert.equal(d.page.data.popChapter, false)
  assert.equal(d.chapter().name, '名'.repeat(30))
})

test('章节设置未完成就退出可接着写，明确取消不会提交或复活修改', t => {
  const d = local(t)
  d.fire('data-cap="open"', { cap: 'open' }, { value: '开场' }, 'input')
  const old = d.chapter().name
  gear(d)
  nameChapter(d, '未完成的新章名')
  const next = d.reload()
  assert.equal(next.chapter().name, old)
  gear(next)
  assert.equal(next.page.data.chapterForm.name, '未完成的新章名')
  next.fire('aria-label="退出章节设置"')
  gear(next)
  assert.equal(next.page.data.chapterForm.name, old)
  assert.equal(next.page.data.storyCaps.open, '开场')
})

test('慢网重复点完成和保存只创建一次，只有回读与输入一致才显示成功', t => {
  const d = local(t)
  Object.assign(d.page.data.formData, { imgUrl: 'media-asset:31' })
  gear(d)
  nameChapter(d, '回读章')
  finish(d)
  for (let i = 0; i < 2; i++) d.fire('accessibility-label="完成故事流编辑"')
  for (let i = 0; i < 2; i++) d.fire('bindtap="saveServerDraft"')
  assert.deepEqual(requests.map(r => r.url), ['/api/topic/v2/create'])
  const posted = JSON.parse(requests[0].data)
  assert.equal(posted.saveDraft, 1)
  assert.equal(posted.chapters[0].name, '回读章')
  requests[0].success({ code: 200, data: { topicId: 71, reviewState: 'DRAFT' } })
  assert.equal(d.page.data.draftSaving, true)
  assert.deepEqual(requests.map(r => r.url), ['/api/topic/v2/create', '/api/topic/author-saved-detail'])
  assert.equal(String(requests[1].data.id), '71')
  const { chapters, ...topic } = posted
  requests[1].success({ code: 200, data: {
    ...topic, topic: { ...topic, id: 71, status: 0, configVersion: 1 }, isDraft: true, editScope: 'FULL',
    chapters: chapters.map((c, i) => ({ ...c, id: i + 1, topicId: 71, cmsTopicNodeList: c.nodes })),
  } })
  assert.equal(d.page.data.resultSheet.title, '草稿已保存到云端', d.page.data.resultSheet.why)
  assert.equal(d.chapter().name, '回读章')
  assert.equal(d.chapter().blocks[0].content, 'aaaaaa')
  assert.equal(requests.length, 2)
})

test('保存一半退出，慢回包不覆盖重开的草稿', t => {
  const d = local(t)
  d.page.data.formData.imgUrl = 'media-asset:31'
  d.fire('accessibility-label="完成故事流编辑"')
  d.fire('bindtap="saveServerDraft"')
  assert.equal(requests.length, 1)
  const [write] = requests
  const next = d.reload()
  assert.equal(next.chapter().blocks[0].content, 'aaaaaa')
  next.fire('bindinput="onStoryTextInput"', { blockkey: 'a', index: 0 }, { value: '接着写', cursor: 3 }, 'input')
  write.success({ code: 200, data: { topicId: 72, reviewState: 'DRAFT' } })
  assert.equal(next.chapter().blocks[0].content, '接着写')
  assert.equal(requests.length, 0)
})

test('顶图新增替换取消和移除，开场句编辑清空，完成章节设置后立即看到', t => {
  const d = editor(t)
  const cap = value => d.fire('data-cap="open"', { cap: 'open' }, { value }, 'input')
  assert.match(xml, /data-cap="open"[^>]*maxlength="500"/)
  for (const n of [1, 2, 0]) {
    const value = String(n).repeat(500)
    app.chooseImage = done => done(n ? ['media-asset:' + n] : [])
    d.fire('bindtap="pickStoryCover"')
    cap(value)
    gear(d)
    finish(d)
    assert.equal(d.page.data.storyCover, 'media-asset:' + (n || 2))
    assert.equal(d.page.data.storyCaps.open, value)
  }
  d.fire('catchtap="removeStoryCover"')
  cap('')
  gear(d)
  finish(d)
  assert.equal(d.page.data.storyCover, '')
  assert.equal(d.page.data.storyCaps.open, '')
})

test('章节设置中断后沿途语音可续写，确认后再关掉不留旧句', t => {
  const d = local(t)
  const c = d.chapter()
  c.id = 1
  c.nodes = [{ id: 1, _localId: 'n1', name: '合成站' }]
  c.blocks.push({ type: 'node', key: 'station', nodeKey: 'n1' })
  const voice = (d, value) => d.fire('accessibility-label="本章沿途语音"', {}, { value }, 'change')
  const rows = require('node:fs').readFileSync(require.resolve('../../pages/publish/fabu/corridor-rows.wxml'), 'utf8')
  const line = (d, value) => d.page[rows.match(/bindinput="(\w+)"[^>]*aria-label="台词"/)[1]]({
    currentTarget: { dataset: { i: 0, field: 'text' } }, detail: { value },
  })
  gear(d)
  voice(d, true)
  line(d, '重开后续写')
  const next = d.reload()
  gear(next)
  assert.equal(next.page.data.chapterVoiceOn, true)
  assert.equal(next.page.data.corridorView.rows[0].text, '重开后续写')
  for (const value of ['', '长'.repeat(501)]) {
    line(next, value)
    finish(next)
    assert.equal(next.page.data.popChapter, true)
  }
  line(next, '续写完成')
  finish(next)
  assert.equal(JSON.parse(next.page.data.formData.journeyStory).corridorBeats[0].text, '续写完成')
  gear(next)
  voice(next, false)
  finish(next)
  assert.equal(JSON.parse(next.page.data.formData.journeyStory || '{}').corridorBeats, undefined)
})

test('改名、删除后补满六人，角色勾选和故事流说话人名单同步', t => {
  const d = editor(t)
  const { page, fire } = d
  const sheet = require('node:fs').readFileSync(require.resolve('../../pages/publish/fabu/cast-sheet.wxml'), 'utf8')
  const cast = (label, value) => {
    const tag = sheet.split('\n').find(line => line.includes('aria-label="' + label + '"'))
    page[tag.match(/bind(?:input|tap)="(\w+)"/)[1]]({ currentTarget: { dataset: { field: 'name' } }, detail: { value } })
  }
  wx.showModal = o => o.success({ confirm: true })
  gear(d)
  fire('accessibility-label="本章角色"', {}, { value: true }, 'change')
  const save = name => { cast('名字（必填）', name); cast('完成编辑角色') }
  for (let i = 0; i < 6; i++) {
    fire('bindtap="addChapterCast"')
    if (!i) {
      for (const bad of ['', '名'.repeat(9)]) {
        save(bad)
        assert.ok(page.data.castEdit.show && page.data.castEdit.errMsg)
      }
    }
    save('角色' + i)
  }
  const [first, second] = page.data.chapterCast
  fire('bindtap="editCastMember"', { id: first.id })
  save('改名')
  fire('bindtap="editCastMember"', { id: second.id })
  cast('删除这个角色')
  assert.equal(page.data.chapterCast.length, 5)
  fire('bindtap="addChapterCast"')
  save('补位')
  assert.equal(page.data.chapterCast.length, 6)
  const six = page.data.chapterCast.map(m => m.id)
  fire('aria-label="打开玩家身份与全部角色"')
  cast('添加角色')
  save('下章')
  cast('完成角色')
  assert.equal(page.data.chapterCast.length, 7)
  assert.equal(page.data.chapterCast[6].on, false)
  assert.deepEqual(page.data.chapterForm.castIds, six)
  assert.deepEqual(page.data.chapterForm.castIds, page.data.chapterCast.filter(m => m.on).map(m => m.id))
  finish(d)
  fire('catchtap="onStoryAdd"', { kind: 'line' })
  assert.deepEqual(page.data.storySpeakers.filter(m => m.color).map(m => m.label), ['改名', '角色2', '角色3', '角色4', '角色5', '补位'])
})

test('中断后重新进入章节设置还原完成要求', t => {
  const d = local(t)
  gear(d)
  d.fire('accessibility-label="全部完成"', {}, { value: false }, 'change')
  d.fire('bindinput="onChapterQuantity"', {}, { value: '2' }, 'input')
  const next = d.reload()
  gear(next)
  assert.equal(next.page.data.runtimeChapterRules.completionType, 'ANY_N')
  assert.equal(next.page.data.runtimeChapterRules.quantity, '2')
})

test('恢复完成要求不覆盖重进故事流后才改的章名', t => {
  const d = local(t)
  gear(d)
  d.fire('accessibility-label="全部完成"', {}, { value: false }, 'change')
  const next = d.reload()
  next.fire('bindinput="onStoryChapterNameInput"', {}, { value: '重进新名' }, 'input')
  gear(next)
  assert.equal(next.page.data.chapterForm.name, '重进新名')
  assert.equal(next.page.data.runtimeChapterRules.completionType, 'ANY_N')
})

test('中断后已确认保存的章节和未提交的草稿分别恢复', t => {
  const d = local(t)
  d.fire('bindinput="onStoryChapterNameInput"', {}, { value: '已确认' }, 'input')
  gear(d)
  nameChapter(d, '待确认')
  const next = d.reload()
  assert.equal(next.chapter().name, '已确认')
  gear(next)
  assert.equal(next.page.data.chapterForm.name, '待确认')
  finish(next)
  assert.equal(next.chapter().name, '待确认')
  gear(next)
  assert.equal(next.page.data.chapterForm.name, '待确认')
})

test('当前章预览按素材号读审核通过的九张图，相册复用同一张，不改稿', async t => {
  const { page, fire, chapter } = editor(t)
  const images = Array.from({ length: 9 }, (_, i) => ({ url: 'media-asset:' + (101 + i) }))
  chapter().blocks.push({ type: 'gallery', key: 'g', layout: 9, images },
    { type: 'dream', key: 'd', images: [{ ...images[4], line: '五' }] })
  let preview
  wx.navigateTo = opts => {
    opts.success({ eventChannel: { emit(name, data) { preview = data } } })
    opts.complete()
  }
  const before = JSON.stringify(chapter())
  fire('bindtap="previewStoryChapter"')
  const ids = []
  while (requests.length) {
    assert.ok(requests.length <= 3)
    const req = requests.pop()
    const id = req.url.match(/^\/api\/media\/asset\/(\d+)$/)[1]
    ids.push(id)
    req.success({ code: 200, data: { assetId: id, mediaType: 'IMAGE', reviewState: 'APPROVED', url: 'https://img.example.test/' + id + '.jpg' } })
    await new Promise(resolve => setImmediate(resolve))
  }
  const blocks = preview.chapters[0].blocks
  assert.deepEqual(blocks.find(b => b.type === 'gallery').images.map(i => i.url),
    images.map((_, i) => 'https://img.example.test/' + (101 + i) + '.jpg'))
  assert.deepEqual(blocks.find(b => b.type === 'dream').images, [{ url: 'https://img.example.test/105.jpg', line: '五' }])
  assert.equal(ids.length, 9)
  assert.equal(JSON.stringify(chapter()), before)
})

test('预览等图时断网、切后台重进，旧请求不能打开页面或解除新预览的连点保护', t => {
  const { page, fire, chapter } = editor(t)
  chapter().blocks.push({ type: 'gallery', layout: 9, key: 'g',
    images: Array.from({ length: 4 }, (_, i) => ({ url: 'media-asset:' + (i + 1) })) })
  const opened = []
  wx.navigateTo = opts => {
    opts.success({ eventChannel: { emit(name, data) { opened.push(data) } } })
    opts.complete()
  }
  const open = () => fire('bindtap="previewStoryChapter"')
  open()
  const old = requests.splice(0)
  assert.equal(old.length, 3)
  page.onHide()
  page.onShow()
  old[0].fail()
  open()
  old[1].fail()
  old[2].fail()
  open()
  assert.equal(requests.length, 3)
  const first = requests.shift()
  first.fail()
  first.fail()
  assert.equal(requests.length, 3)
  requests.shift().fail()
  requests.shift().fail()
  assert.equal(opened.length, 0)
  requests.shift().fail()
  assert.equal(opened.length, 1)
})
