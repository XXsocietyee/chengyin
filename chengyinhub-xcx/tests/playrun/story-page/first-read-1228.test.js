'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { open, fetched } = require('./kit.js')
const { layerOf } = require('./order.js')
const book = 'GET /api/play/journey/casebook'
const quizzes = () => fetched.filter(id => /q-shell\/contract|story\/quiz|core\/haptic/.test(id))

async function first(t) {
  fetched.length = 0
  const w = await open({
    rolls: [15],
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

test('首屏回调晚于退出：不在下一页取旧局的题面与案件册', async t => {
  const w = await first(t)
  w.close()
  w.painted()
  assert.ok(!w.log.includes(book))
  assert.deepEqual(quizzes(), [])
})
