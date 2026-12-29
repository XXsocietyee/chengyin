'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { component } = require('../story-page/mount.js')
const draw = require('../story-page/film-draw.js')
const lead = require('../../../pages/play/utils/dice-lead.js')
const { _diceSend } = require('../../../pages/play/utils/dice-run.js').methods()
const { STATE } = require('../../../pages/play/utils/dice-plain.js')
const stop = require.resolve('../../../pages/playrun/components/story-stop/index.js').slice(0, -3)
const ending = require.resolve('../../../pages/playrun/components/story-ending/index.js').slice(0, -3)

function card(prior, props = {}) {
  const n = { nodeId: 1, chapterId: 1, name: '1', done: true }
  const items = [{ kind: 'stopdone', nodeId: 1, ...props }]
  return lead.cards({ data: { dice: { on: true }, nodes: [n], chapter: { id: prior ? 2 : 1 },
    chapterParas: prior ? [] : items, chapterPrior: prior ? [{ id: 1, items }] : [] } })[1]
}
const anchor = (data, reduced = false, small = false) => draw.tree(stop, { data, reduced, small }, () => null)[0]

test('续玩本章、往章只有站名与完成标记时合成一行', () => {
  for (const prior of [true, false]) {
    const m = card(prior), row = anchor(m)
    assert.equal(m.result, '')
    assert.ok(m.doneLabel)
    assert.match(row[2].class, /stop-anchor.*stop-line/)
    assert.equal(row[2].style, undefined)
    assert.equal(row[3][0][3][0][2], m.name)
    assert.equal(row[3][1][3][0][2], m.doneLabel)
  }
})

test('本站无地图时随内容撑开，回落从短卡起步，图片、回看、题面保留原高度', () => {
  const m = card(false)
  for (const data of [card(true, { mineImg: '1' }), card(false, { mine: '1' }),
    { ...m, review: true }, { ...m, type: 'spell', bits: ['1'] }]) {
    assert.equal(anchor(data)[2].style, 'height:236.080px;')
  }
  const live = { ...m, done: false, place: true }, fold = { ...m, fold: true }
  assert.equal(anchor(live)[2].style, 'height:auto;')
  assert.match(anchor(fold)[2].style, /^height:208\.000px;transition:/)
  assert.match(anchor(fold, false, true)[2].style, /^height:236\.080px;transition:/)
  assert.equal(anchor(fold, true)[2].style, 'height:236.080px;')
})

const raw = '「3.14」……。', shown = '「3.14」……'
const res = { code: 200, data: { enabled: true, phase: 'DONE', end: { final: true },
  ending: { lines: Object.freeze([raw]) }, echo: [{ stop: 1, text: raw }] } }
function read(data, reply = res) {
  return _diceSend.call({ data, _diceRead: async () => reply }, STATE, 'GET', {})
}

test('结尾展示副本保留数字、引号和省略号，四套外观仍按行或逐字显示', async () => {
  const view = await read({ dice: { on: true } })
  assert.deepEqual(view.data.ending.lines, [shown])
  assert.equal(res.data.ending.lines[0], raw)
  assert.equal(view.data.echo, res.data.echo)
  assert.equal(view.data.end, res.data.end)
  for (const look of ['stardust', 'paper', 'survival', 'cyber']) {
    const c = component(ending, { look, run: view.data, part: 'last', show: true })
    try {
      c.up()
      const rows = c.data.last.paras.flatMap(p => p.rows)
      assert.equal(rows.map(r => look === 'stardust' ? r.text : r.chars.map(v => v.c).join('')).join(''), shown)
    } finally { c.gone() }
  }
})

test('圣诞、未开掷骰、未定与异常回执不改写', async () => {
  const data = { dice: { on: true } }
  assert.deepEqual(await read({ ...data, carol: true }), { obsolete: true })
  assert.deepEqual(await read({ dice: { on: false }, carol: false, topicId: 1 }), { obsolete: true })   // 没开掷骰不发请求
  for (const reply of [{ ...res, code: 500 }, { ...res, data: { ...res.data, end: { final: false } } }]) {
    assert.equal(await read(data, reply), reply)
  }
})
