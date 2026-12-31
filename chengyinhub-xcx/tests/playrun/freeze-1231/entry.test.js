'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { open, sleep } = require('../m7-q/kit')

for (const late of ['ink', 'up']) test('进题中返回，' + late + ' 晚回且没有 gone，900ms 后交还正文', async t => {
  const w = await open()
  t.after(() => w.close())
  const p = w.page, hear = p.onQuizAct
  const queued = []
  p.onQuizAct = function (e) {
    if (['ink', 'up', 'gone'].includes(e.detail.type)) queued.push(e)
    else hear.call(this, e)
  }
  await w.enter()
  await w.start(1)
  await w.until(() => queued.some(e => e.detail.type === 'up'), '题壳已发出 up')
  const q = p._quizNow
  assert.ok(q.sent && !q.up)
  p.closePlayKit()
  assert.ok(q.fold)
  const veil = q.veil, show = p._quizVeil
  p._quizVeil = () => assert.fail('迟到的事件重新盖住正文')
  hear.call(p, queued.find(e => e.detail.type === late) || { detail: { type: late } })
  p._quizVeil = show
  await sleep(120)
  assert.ok(q.folded && !p._quizNow, '收题兜底被迟到事件取消')
  assert.ok(q.veil === veil && !q.up, '收题时又盖上正文或登记开题')
  assert.ok(!p.data.quiz.lock && !p.data.quiz.veil && !p.data.quiz.fold)
})

test('滑动中列表节点失效，停止滚动失败也要接着开题', async t => {
  const w = await open()
  t.after(() => w.close())
  await w.enter()
  await w.start(1)
  const p = w.page
  assert.ok(p._quizOwn())
  let tried = false, resumed = false
  p._quizRects = (_, cb) => cb({ scrollTop: 5, node: { scrollTo() { tried = true; throw Error('detached scroll-view') } } }, [{ height: 80, bottom: 500 }])
  p._quizAim(false, () => { resumed = true })
  assert.ok(tried && resumed)
})
