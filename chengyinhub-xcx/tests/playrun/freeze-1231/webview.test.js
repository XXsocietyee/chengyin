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
