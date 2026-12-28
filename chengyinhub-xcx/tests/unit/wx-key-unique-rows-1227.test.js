'use strict'
// 重复单元格文字、重复列名、重复图片地址均使用唯一序号 key，不依赖 *this。
// 同时锁住 routeBefore 只有在章首卡 (dice.leads[chapter.id]) 真的在时才隐藏，避免普通主题无坐标或多站时两样都不出。
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ROOT = path.resolve(__dirname, '../..')
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8')

function loadComp(rel) {
  let def
  const prev = global.Component, behavior = global.Behavior
  global.Behavior = d => d
  global.Component = (d) => { def = d }
  try {
    delete require.cache[path.join(ROOT, rel)]
    require(path.join(ROOT, rel))
  } finally {
    global.Component = prev
    global.Behavior = behavior
  }
  return def
}

const uniq = (arr) => new Set(arr).size === arr.length

test('dailysign & objectcard outcomeCard.imageRows: 重复图片 URL 也有唯一 key', () => {
  for (const rel of [
    'pages/playkit/components/playkit-dailysign/index.js',
    'pages/playkit/components/playkit-objectcard/index.js',
  ]) {
    const def = loadComp(rel)
    const obsKey = Object.keys(def.observers).find((k) => k.includes('outcomeRules'))
    assert.ok(obsKey, rel + ' outcomeRules observer')
    const state = { outcomeCard: null }
    const ctx = { data: state, setData(p) { Object.assign(state, p) } }
    def.observers[obsKey].call(ctx, true, { pass: { reply: 'ok', images: ['https://a.test/1.png', 'https://a.test/1.png'] } })
    assert.equal(state.outcomeCard.imageRows.length, 2)
    assert.ok(uniq(state.outcomeCard.imageRows.map((r) => r.i)))
  }
})

test('q-table frameHead/frameRows: 同行两格都是「无」、两列同名也有唯一 key', () => {
  const def = loadComp('pages/playrun/components/q-table/index.js')
  const state = {}
  const ctx = { data: state, setData(p) { Object.assign(state, p) } }
  def.observers.frame.call(ctx, { columns: ['备注', '备注'], rows: [{ id: 'r1', cells: ['无', '无'] }] })
  assert.deepEqual(state.frameHead.map((x) => x.k), [0, 1])
  assert.deepEqual(state.frameRows[0].cellRows.map((x) => x.c), [0, 1])
  assert.deepEqual(state.frameRows[0].cellRows.map((x) => x.t), ['无', '无'])
})

test('playkit-qa stillHead/stillRows: 同行两格都是「无」、两列同名也有唯一 key', () => {
  const def = loadComp('pages/playkit/components/playkit-qa/index.js')
  const state = { still: { look: 'stardust', pal: 'default', columns: ['备注', '备注'], rows: [{ id: 'r1', cells: ['无', '无'] }] } }
  const ctx = { data: state, setData(p) { Object.assign(state, p) }, _syncDock() {} }
  def.lifetimes.attached.call(ctx)
  assert.deepEqual(state.stillHead.map((x) => x.k), [0, 1])
  assert.deepEqual(state.stillRows[0].cellRows.map((x) => x.c), [0, 1])
  assert.deepEqual(state.stillRows[0].cellRows.map((x) => x.t), ['无', '无'])
})

test('routeBefore: 普通主题没有章首卡时仍保留路线块，只有章首卡真的在才隐藏', () => {
  const wxml = read('pages/play/index.wxml')
  const m = wxml.match(/class="ch-route ch-route--flow"[^>]*wx:if="\{\{([^}]+)\}\}"/)
  assert.ok(m, 'ch-route wx:if must exist')
  const evalCond = (d) => new Function('d', 'with(d){return (' + m[1] + ')}')(d)
  assert.equal(evalCond({ item: { routeBefore: true }, modern: true, chapter: { id: 10 }, dice: { leads: {} } }), true)
  assert.equal(evalCond({ item: { routeBefore: true }, modern: true, chapter: { id: 10 }, dice: { leads: { 10: { id: 10 } } } }), false)
  assert.equal(evalCond({ item: { routeBefore: true }, modern: false, chapter: { id: 10 }, dice: { leads: {} } }), true)
})
