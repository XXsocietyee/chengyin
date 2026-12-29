'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const xml = require('node:fs').readFileSync(require.resolve('../../pages/publish/fabu/index.wxml'), 'utf8')
let definition
global.Page = page => { definition = page }
global.getApp = () => ({ globalData: {}, getUserID: () => 7, sendRequest() {} })
global.wx = { getStorageSync() {}, setStorageSync() {}, showToast() {}, nextTick: fn => fn(),
  getSystemInfoSync: () => ({ windowWidth: 320 }) }
require('../../pages/publish/fabu/index.js')

function editor(t) {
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
    const handler = tag.match(/(?:bind|catch)(?:tap|input)="(\w+)"/)[1]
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
