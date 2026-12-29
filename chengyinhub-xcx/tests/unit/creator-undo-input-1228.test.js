'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const xml = require('node:fs').readFileSync(require.resolve('../../pages/publish/fabu/index.wxml'), 'utf8')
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
  require('../../utils/roleGuard').clear()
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
  function fire(selector, dataset = {}, detail = {}) {
    const tag = xml.match(/<[\w-]+\s(?:[^">]|"[^"]*")*>/g).find(v => v.includes(selector))
    const handler = tag.match(/(?:bind|catch)(?:tap|input|:press)="(\w+)"/)[1]
    page[handler]({ currentTarget: { dataset }, detail })
  }
  Object.assign(page.data.formData, { productType: 1, name: '合成主题', chapters: [] })
  fire('aria-label="添加章节"')
  const chapter = () => page.data.formData.chapters[0]
  const add = () => fire('catchtap="onStoryAdd"', { kind: 'text' })
  add()
  assert.ok(page.data.storyUndo.canUndo)
  return { data: page.data, chapter, add, fire }
}

test('段落输入使旧撤销失效，排队的点击也不能把长文清空，新插入仍可撤销', t => {
  const { data, chapter, add, fire } = editor(t)
  const value = '甲'.repeat(4999) + '🌱乙'
  fire('bindinput="onStoryTextInput"', { blockkey: chapter().blocks[0].key, index: 0 }, { value, cursor: value.length })
  assert.equal(data.storyEditor.focusCursor, 3)
  assert.equal(data.storyUndo.show, false)
  fire('bindtap="undoStoryStep"')
  assert.equal(chapter().blocks.map(b => b.content).join(''), value)
  add()
  assert.equal(chapter().blocks.length, 3)
  fire('bindtap="undoStoryStep"')
  assert.equal(chapter().blocks.length, 2)
  assert.equal(chapter().blocks.map(b => b.content).join(''), value)
})

test('输入章名和开场白后，过期的整章撤销不能抹掉新字', t => {
  const { chapter, add, fire, data } = editor(t)
  fire('bindinput="onStoryChapterNameInput"', {}, { value: '新章名' })
  fire('bindtap="undoStoryStep"')
  assert.equal(chapter().name, '新章名')
  add()
  fire('data-cap="open"', { cap: 'open' }, { value: '新开场白' })
  fire('bindtap="undoStoryStep"')
  assert.equal(data.storyCaps.open, '新开场白')
})

for (const method of [4, '5', 1]) {
  test('空白故事从玩法模板选择到正文落块，参与方式 ' + method, t => {
    const { chapter, fire, data } = editor(t)
    fire('bindinput="onStoryTextInput"', { blockkey: chapter().blocks[0].key }, { value: '正文', cursor: 2 })
    fire('catchtap="onStoryAdd"', { kind: 'node' })
    assert.equal(data.nodeSheetView, 'games')
    const row = { id: 601, title: '合成任务', validationMethod: method, advancedConfigJson: '{}', status: 1, draftStatus: 1 }
    for (const r of requests.splice(0)) {
      r.success({ code: 200, data: { rows: r.url.endsWith('/my-list') ? [row] : [], total: 0 } })
    }
    fire('data-source="mine"', { id: row.id, source: 'mine' })
    fire('bindtap="confirmTemp"')
    if (method !== 1) {
      assert.equal(chapter().nodes.length, 0)
      assert.equal(data.nodeSheetView, 'detail')
      assert.match(xml, /wx:if="{{!nodesForm\._storyGame}}"[^>]+bind:press="choosePoiForNode"/)
      assert.equal(!!data.nodesForm._storyGame, false, '必须显示地点行')
      wx.chooseLocation = options => options.success({ name: '合成站', address: '模拟地点', latitude: 1, longitude: 2 })
      t.after(() => { delete wx.chooseLocation })
      fire('bind:press="choosePoiForNode"')
      fire('aria-label="完成节点编辑"')
      const permission = requests.shift()
      assert.equal(permission.url, '/api/role/info')
      permission.success({ code: 200, data: { permission: { maxNodesPerTheme: 9 } } })
      assert.equal(chapter().nodes[0].address, '模拟地点')
    } else assert.equal(chapter().nodes[0]._storyGame, true)
    assert.equal(data.popChapterNodes, false)
    assert.deepEqual(chapter().blocks.map(b => b.type), ['text', 'node'])
    assert.equal(chapter().nodes[0].templateId, row.id)
    assert.equal(chapter().blocks[0].content, '正文')
  })
}

test('已有图片的说明和分支文案不能被旧撤销覆盖', t => {
  const { chapter, fire, data } = editor(t)
  fire('catchtap="onStoryAdd"', { kind: 'gallery' })
  fire('catchtap="onStoryGalleryLayout"', { n: 1 })
  const img = chapter().blocks.find(b => b.type === 'gallery')
  app.chooseImage = done => done(['https://images.invalid/a.png'])
  t.after(() => { delete app.chooseImage })
  fire('catchtap="fillStoryGalleryCell"', { blockkey: img.key, index: 0 })
  assert.ok(chapter().blocks.find(b => b.key === img.key).images.length)
  fire('bindinput="onStoryGalleryCaptionInput"', { blockkey: img.key }, { value: '图注' })
  assert.equal(data.storyUndo.canUndo, false)
  fire('bindtap="undoStoryStep"')
  assert.equal(chapter().blocks.find(b => b.key === img.key)?.altText, '图注')
  fire('catchtap="onStoryAdd"', { kind: 'branch' })
  assert.equal(data.storyUndo.canUndo, true)
  fire('bindinput="onStoryBranchQuestion"', {}, { value: '选哪边' })
  fire('bindtap="undoStoryStep"')
  assert.equal(chapter().blocks.find(b => b.type === 'branch')?.content, '选哪边')
})
