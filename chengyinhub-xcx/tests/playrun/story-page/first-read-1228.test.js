'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { open, fetched } = require('./kit.js')
const { layerOf } = require('./order.js')
const book = 'GET /api/play/journey/casebook'
const quizzes = () => fetched.filter(id => /q-shell\/contract|story\/quiz|core\/haptic/.test(id))

async function first(t, onBook) {
  fetched.length = 0
  const w = await open({
    rolls: [15],
    serve(r) {
      if (onBook && r.method + ' ' + r.url === book) { onBook(r); return true }
    },
    body(d) { d.nodes[1].advancedConfigJson = JSON.stringify({ qa: { enabled: true } }) },
    pack(id) { if (id.endsWith('/core/fonts.js')) return new Promise(() => {}) },
  })
  t.after(() => w.close())
  const p = w.page, set = p.setData
  p.setData = (patch, cb) => {
    if (patch.order !== 'read') return set(patch, cb)
    set(patch)
    w.painted = () => cb && cb.call(p)
  }
  await w.enter()
  await w.tap('run-duel')
  await w.until(() => w.run.start, '开局掷出')
  if (!w.run.start.final) await w.tap('run-duel', 1)
  await w.tap('run-duel')
  await w.tap('run-open')
  await w.tap('run-points')
  await w.until(() => w.run.stat, '分好点')
  await w.tap('run-points')
  await w.until(() => w.painted && layerOf(p.data) === 'story', '字体不回也能读正文')
  assert.ok(p.data.chapterParas.length)
  assert.ok(fetched.some(id => id.endsWith('/core/fonts.js')))
  return w
}

test('掷骰新开：读到第一屏以后才预取后站题面、查案件册', async t => {
  const w = await first(t)
  assert.deepEqual(quizzes(), [])
  assert.ok(!w.log.includes(book))
  w.painted()
  await w.until(() => w.page._quizC && w.log.includes(book), '首屏回调以后补取')
  assert.equal(quizzes().length, 3)
  assert.equal(w.log.filter(x => x === book).length, 1)
})

test('已交付首行：重复回调和重新拉节点都不重问成功的案件册', async t => {
  const w = await first(t, r => r.success({ code: 200, data: { facts: [{}] } }))
  assert.ok(w.page.data.chapterParas.some(p => p.in && p.kind === 'text' && p.text))
  assert.ok(!w.log.includes(book))
  w.painted(); w.painted()
  await w.until(() => w.page.data.hasCasebook, '案件册入口出现')
  w.page.loadData(false)
  await w.until(() => w.page._playLoadSettled === 2, '重新核过节点')
  assert.equal(w.log.filter(x => x === book).length, 1)
})

test('首屏回调到了但正文还在盖图后：撤盖、露字的回调后才问一次', async t => {
  const w = await first(t)
  const p = w.page
  p.setData({ 'enterIn.on': true, 'chapterParas[0].in': false })
  assert.equal(layerOf(p.data), 'enter')
  w.painted()
  assert.ok(!w.log.includes(book))
  p.setData({ 'enterIn.on': false })
  assert.ok(!w.log.includes(book))
  p.setData({ 'chapterParas[0].in': true })
  await w.until(() => w.log.includes(book), '露字后补问')
  p.setData({ 'chapterParas[0].in': true })
  assert.equal(w.log.filter(x => x === book).length, 1)
})

test('首行回调前换局：旧回调不能替另一局问案件册', async t => {
  const w = await first(t)
  w.page._routeState = { ...w.page._routeState, sessionId: '918' }
  w.painted(); w.painted()
  assert.ok(!w.log.includes(book))
})

test('案件册第一次断网，重连重新读节点后补问一次', async t => {
  let failed = false
  const w = await first(t, r => {
    if (!failed) { failed = true; r.fail({ errMsg: 'request:fail' }) }
    else r.success({ code: 200, data: { facts: [{}] } })
  })
  w.painted()
  await w.until(() => failed, '第一次断网')
  w.page.loadData(false)
  await w.until(() => w.page.data.hasCasebook, '重连补到案件册')
  assert.equal(w.log.filter(x => x === book).length, 2)
})

test('首屏回调晚于退出：不在下一页取旧局的题面与案件册', async t => {
  const w = await first(t)
  w.close()
  w.painted()
  assert.ok(!w.log.includes(book))
  assert.deepEqual(quizzes(), [])
})

test('详情进入：掷骰包未到先读局，分包回来复用，直到玩家动作都不写', async t => {
  let finish
  const run = new Promise(resolve => { finish = resolve })
  const w = await open({ pack: id => id.endsWith('/playrun/entry.js') ? run : undefined })
  t.after(() => { finish(); w.close() })
  const state = () => w.log.filter(x => x === 'GET /api/play/check/run/state').length
  await w.enter()
  await w.until(() => w.page.data.order === 'dice', '等掷骰')
  assert.equal(w.page.data.dice.ready, false)
  assert.equal(state(), 1)
  assert.ok(w.page._diceSoon)
  finish()
  await w.until(() => w.scene === 'open', '等开局')
  assert.equal(state(), 1)
  assert.ok(!w.log.some(x => x.startsWith('POST ')))
})
