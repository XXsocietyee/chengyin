'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { launch, open } = require('./kit')

test('最后一掷宿主按真实共享变量遮住正文，撤掉后恢复', async t => {
  const b = await launch()
  t.after(() => b.close())
  const w = await open(b, { sky: 1, look: 'cyber', end: '赢', said: 0, chapter: 1 })
  try {
    for (const veil of [true, false]) {
      await w.p.evaluate(value => window.STORY._diceSet({ veil: value, fold: false }), veil)
      await w.run(32)
      const view = await w.p.evaluate(() => ({
        opacity: getComputedStyle(document.querySelector('.old')).opacity,
        shared: window.STORY._diceG.v.value,
        style: window.STORY.data.stage,
      }))
      assert.equal(view.shared, Number(veil))
      assert.equal(view.opacity, String(Number(!veil)))
      assert.match(view.style, new RegExp('opacity:' + Number(!veil) + '(?:;|$)'))
    }
    assert.deepEqual(w.errs, [])
  } finally { await w.close() }
})
