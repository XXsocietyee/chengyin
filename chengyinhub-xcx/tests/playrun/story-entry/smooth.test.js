'use strict'
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { start, sleep, X } = require('../q-stuck/kit.js')

async function story(t, sky) {
  const w = await start({ cut: true, kinds: ['choice'], body(d) {
    if (d.routeState.sessionId === '71') d.routeState.sessionId = String(w.run.sessionId)
  } })
  t.after(() => w.close())
  const p = w.page, set = p.setData
  w.repeats = []
  p.setData = function (patch, cb) {
    for (const k of ['helpPanel', 'dice.own']) {
      const was = k === 'helpPanel' ? p.data.helpPanel : p.data.dice.own
      if (k in patch && JSON.stringify(was) === JSON.stringify(patch[k])) w.repeats.push(k)
    }
    return set.call(this, patch, cb)
  }
  await w.opening()
  await w.door()
  p.data.sky = sky
  return w
}

test('Skyline 点站卡立即有反应，不等一个不会用来滚动的框，开题仍量入场的字', async t => {
  const w = await story(t, true), p = w.page
  const tap = /catchtap="(onSeatGo)"/.exec(fs.readFileSync(X + '/pages/play/dice-card.wxml', 'utf8'))[1]
  const query = p.createSelectorQuery, seen = []
  p.createSelectorQuery = () => {
    const q = query()
    for (const k of ['select', 'selectAll']) {
      const select = q[k]
      q[k] = s => { seen.push(s); return select.call(q, s) }
    }
    return q
  }
  const n = p.data.nextNode
  const e = { currentTarget: { dataset: { nodeid: n.nodeId, ch: p.data.chapter.id } } }
  w.lag = 500
  p[tap](e)
  assert.ok(p.data.dice.going)
  await w.until(() => w.ph === 'play', '题可作答')
  assert.ok(w.shell.data.on && p.data.quiz.lock)
  assert.ok(seen.includes('.chfull__para'))
  assert.deepEqual(seen.filter(s => s.startsWith('#chapter-block-')), [])
  await w.until(() => w.log.includes('GET /api/play/help'), '慢网下提示读取也已发出')
  assert.equal(w.log.filter(s => s === 'POST /api/play/advanced/start').length, 1)
  assert.equal(w.log.filter(s => s === 'GET /api/play/help').length, 1)
})

test('读到这一站再点正文，不重发同一段范围和相同提示面板', async t => {
  const w = await story(t, false)
  await w.start(1)
  await sleep(80)
  assert.ok(w.shell.data.on && w.page.data.dice.own)
  assert.equal(String(w.page.data.helpPanel.nodeId), String(w.page.data.nextNode.nodeId))
  assert.deepEqual(w.repeats, [])
})
