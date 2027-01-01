'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { route, sleep } = require('./route')

test('WebView 第四站打开后滚动区归零，未答返回仍在点卡位置', async t => {
  const w = await route('cyber', true)
  t.after(() => w.close())
  const p = w.page
  assert.equal(p.data.sky, false)
  for (const reset of [true, false]) {
    w.box.swipe(-80)
    const top = w.box.top
    assert.ok(top > 100)
    w.tapCard()
    await w.until(() => w.ph === 'play' && p._quizNow?.up, '第四站')
    await sleep(150)
    if (reset) w.box.put(0, 'webview')
    w.shell.onClose()
    await w.until(() => w.scene === 'story' && !p._quizNow, '返回正文')
    await sleep(150)
    assert.equal(w.box.top, top)
    assert.equal(w.done.size, 3)
  }
})

test('WebView 首次退题揭幕前滚动非零，按进题前站卡坐标归位，手滑后不再抢', async t => {
  const w = await route('cyber', true)
  t.after(() => w.close())
  const p = w.page, measure = p._quizRects, b = w.box
  b.swipe(-400)
  const at = b.top
  let y = at + 380
  p._quizRects = function (sels, cb) {
    measure.call(this, sels, (box, rows) => {
      if (sels.includes('#nextSeat')) rows[sels.indexOf('#nextSeat')] = { top: y - b.top, height: 320 }
      cb(box, rows)
    })
  }
  w.tapCard()
  await w.until(() => w.ph === 'play' && p._quizNow?.up, '开题')
  await sleep(150)
  b.put(at - 75, 'webview')
  w.shell.onClose()
  await w.until(() => p.data.quiz.fold && p.data.quiz.veil, '退场时正文仍未露出')
  y += 148 // 宽 390 对应 560 截图的 212 像素，前文晚一拍才撑开
  await w.until(() => !p.data.quiz.veil, '正文淡入')
  const moves = b.moves.length
  await w.until(() => w.scene === 'story' && !p._quizNow, '返回正文')
  await sleep(360)
  assert.equal(b.moves.length, moves, '淡入后不再调位置')
  assert.ok(Math.abs(y - b.top - 380) <= 1, [y, b.top])
  p._storyTouchAt = Date.now()
  b.swipe(-60)
  await sleep(250)
  assert.equal(y - b.top, 440)
})
