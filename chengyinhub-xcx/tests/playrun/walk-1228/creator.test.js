'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { judge } = require('../../../../contract/dice-run/rules.js')
const file = path.resolve(__dirname, '../../../pages/publishkit/components/run-rules/index')
const xml = fs.readFileSync(file + '.wxml', 'utf8')

// 只挂设定表，事件从模板读，父页把 change 的值回传。
function editor(t, value, stops = []) {
  let def
  const before = global.Component
  global.Component = config => { def = config }
  t.after(() => { global.Component = before })
  delete require.cache[require.resolve(file)]
  require(file)
  const c = {
    ...def.methods, data: { ...structuredClone(def.data), stops }, sent: [],
    setData(patch, cb) { Object.assign(this.data, patch); if (cb) cb() },
    triggerEvent(name, detail) {
      if (name === 'change') { this.sent.push(detail.value); receive(detail.value) }
      // 开关由页面的 onDiceSheet 存着，再传回 open
      if (name === 'sheetchange') { this.data.open = detail.open; def.observers.open.call(this, detail.open) }
    },
  }
  function receive(v) {
    c.data.value = v
    def.observers['value, stops, endings, pics, problems'].call(c, v)
  }
  receive(value)
  c.fire = (selector, detail, dataset) => {
    const tag = xml.split('\n').find(line => line.includes(selector))
    const handler = tag.match(/bind:?(?:change|tap|back|press)="(\w+)"/)[1]
    c[handler]({ detail, currentTarget: { dataset } })
  }
  return c
}

// 和页面相同的两个固定加成、零幸运、再掷一次。用合同穷举两次骰面。
function chance(need, plus) {
  let wins = 0
  for (let i = 1; i <= 20; i++) for (let j = 1; j <= 20; j++) {
    if (judge(i, need, plus, 0).ok || judge(j, need, plus, 0).ok) wins++
  }
  return Math.round(wins / 4) + '%'
}

test('作者调高门槛、关掉再打开，机会仍计入掷出 20 必过', t => {
  const c = editor(t, null)
  assert.equal(c.data.on, false)
  assert.equal(c.sent.length, 0)
  const toggle = value => c.fire('<cy-switch ', { value })
  toggle(true)
  c.fire('aria-label="掷骰设定 ')
  assert.ok(c.data.open && c.data.on)
  assert.match(xml, /wx:for="\{\{item.odds\}\}".*>\{\{odd\}\}/)
  for (const [key, value] of [['midNeed', 26], ['endNeed', 30]]) {
    c.fire('<cy-stepper ', { value }, { key })
    assert.equal(c.sent.at(-1)[key], value)
  }
  c.fire('<cy-sheet-nav ')
  toggle(false)
  assert.equal(c.sent.at(-1).enabled, false)
  assert.equal(c.data.on, false)
  toggle(true)
  c.fire('aria-label="掷骰设定 ')
  assert.equal(c.data.summary, '11 · 26 · 30')
  for (const [i, plus] of [[1, 6], [2, 9]]) {
    const row = c.data.needs[i]
    assert.deepEqual(row.odds, ['小心走 ' + chance(row.value, plus), '随便走 ' + chance(row.value, 1)])
  }
})

test('作者把掷骰放到下一章，连点存草稿、断网，再试仍是所选段落', t => {
  const base = path.resolve(__dirname, '../../../pages/publish/fabu')
  const main = fs.readFileSync(path.join(base, 'index.wxml'), 'utf8')
  const detail = fs.readFileSync(path.join(base, 'topic-detail-sheet.wxml'), 'utf8')
  const requests = [], store = new Map()
  let config
  const app = {
    globalData: {}, getUserID: () => 7, getAuthorization: () => 's', getSession: () => ({ getRevision: () => 1 }),
    getNickname: () => '', getAvatar: () => '', getUserInfo: () => null, getToken: () => '',
    sendRequest: r => requests.push(r), tips() {}, getRequestErrorMessage: (_, msg) => msg,
  }
  const wx = {
    getStorageSync: k => store.get(k), setStorageSync: (k, v) => store.set(k, v), removeStorageSync: k => store.delete(k),
    getSystemInfoSync: () => ({ windowWidth: 375 }), showToast() {}, showModal() {}, showLoading() {}, hideLoading() {},
    createMapContext: () => ({}), nextTick: f => f(), pageScrollTo() {},
  }
  const before = { wx: global.wx, getApp: global.getApp, Page: global.Page }
  Object.assign(global, { wx, getApp: () => app, Page: def => { config = def } })
  t.after(() => { clearTimeout(page._routeMapTimer); Object.assign(global, before) })
  require(path.join(base, 'index.js'))
  const page = {
    ...config, data: structuredClone(config.data),
    setData(patch, cb) {
      for (const [key, value] of Object.entries(patch)) {
        const keys = key.replace(/\[(\d+)\]/g, '.$1').split('.'), last = keys.pop()
        keys.reduce((o, k) => o[k], this.data)[last] = value
      }
      if (cb) cb()
    },
  }
  const d = page.data
  Object.assign(d, { draftUuid: 'walk', draftMemberId: 7, editingTopicId: '77' })
  const rules = { schemaVersion: 1, diceRun: { enabled: true, afterStop: 1, afterKey: 'a' } }
  page.applyEditingTopic({
    editScope: 'FULL', isDraft: true, tickets: [],
    topic: { id: 77, name: '合成主题', productType: 2, publishMode: 'pro', journeyRulesJson: JSON.stringify(rules) },
    chapters: [1, 2].map(id => ({
      id, name: '章' + id, cmsTopicNodeList: [{ id, name: '站' + id, nodeTime: 20 }],
      blocks: id === 1 ? [{ type: 'node', key: 'n1', nodeId: 1 }, { type: 'text', key: 'a', content: '段1' }]
        : [{ type: 'text', key: 'a', content: '段2' }, { type: 'node', key: 'n2', nodeId: 2 }],
    })),
  })
  Object.assign(d, { editIsDraft: true, editLoaded: true, editorPage: 1 })
  Object.assign(d.formData, { imgUrl: 'media-asset:1', configVersion: 5 })
  const press = (src, label) => {
    const line = src.split('\n').find(l => l.includes(label) && l.includes('bindtap='))
    page[line.match(/bindtap="(\w+)"/)[1]]()
  }
  press(main, '打开主题详情')
  assert.ok(d.topicDetailShow)
  const c = editor(t, d.diceRun, d.diceStops)
  const change = detail.match(/<run-rules .*?bind:change="(\w+)"/)[1]
  const emit = c.triggerEvent.bind(c)
  c.triggerEvent = (name, data) => {
    if (name === 'change') page[change]({ detail: data })
    emit(name, data)
  }
  c.fire('aria-label="掷骰设定 ')
  c.fire('title="哪一段后面"', {}, { key: 'line' })
  const row = c.data.lineRows.find(r => r.text === '段2')
  c.fire('wx:for="{{lineRows}}"', {}, { i: row.i, para: row.para })
  assert.equal(c.data.lineText, '段2')
  c.fire('<cy-sheet-nav ')
  press(detail, 'closeTopicDetail')
  const save = () => press(main, '保存草稿到云端')
  const writes = () => requests.filter(r => r.url.endsWith('/v2/update'))
  save()
  save()
  assert.equal(writes().length, 1)
  assert.equal(d.draftSaving, true)
  writes()[0].fail({ errMsg: 'request:fail' })
  assert.equal(d.draftSaving, false)
  assert.equal(d.resultSheet.kind, 'fail')
  assert.equal(d.resultSheet.show, true)
  page[main.match(/bind:close="(closeResultSheet)"/)[1]]()
  save()
  const body = JSON.parse(writes()[0].data)
  assert.equal(body.saveDraft, 1)
  assert.equal(JSON.parse(body.journeyRules).diceRun.afterChapter, '2')
  assert.equal(writes().length, 1, '回执不明时不能重写')
  const read = requests.at(-1)
  assert.equal(read.url, '/api/topic/author-saved-detail')
  assert.equal(String(read.data.id), '77')
  read.fail({ errMsg: 'request:fail' })
  assert.equal(d.resultSheet.kind, 'fail')
  assert.equal(d.resultSheet.meta, '草稿仍在本机')
  page[main.match(/bind:close="(closeResultSheet)"/)[1]]()
  press(main, '打开主题详情')
  const reopened = editor(t, d.diceRun, d.diceStops)
  reopened.fire('aria-label="掷骰设定 ')
  assert.equal(reopened.data.lineText, '段2')
  assert.ok(requests.every(r => !r.url.includes('publish-draft')))
})
