'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { root, looks, css, open } = require('./browser')
const draw = require('../story-page/film-draw')

async function measure(p, file, rows, selector) {
  const style = css(file + '.wxss', p.viewportSize().width)
  await p.setContent('<style>body{margin:0;--cy-page-x:16px;--cy-space-3:12px}' + style + '</style><div id="app"></div>')
  await p.evaluate(draw.browser)
  await p.evaluate(r => window.PATCH(r, {}), rows)
  return p.locator(selector).evaluateAll(nodes => nodes.map(n => {
    const { left, right, width, height } = n.getBoundingClientRect()
    return { left, right, width, height }
  }))
}

test('故事顶栏进度、背包和工具各有 44px，点按区域不相交', async t => {
  const p = await open(t)
  await p.route('https://**', r => r.abort())
  for (const width of [320, 360, 390, 430]) {
    await p.setViewportSize({ width, height: 568 })
    for (const look of looks) {
      const data = { chapterFull: true, modern: true, chapter: { name: '第一章' }, total: 8, order: 'read',
        lookOn: true, lookClass: 'look--' + look + ' look-dice', chrome: { contentTop: 80 },
        reducedMotion: true, dice: { on: true, ready: true, scene: 'story' } }
      const rows = draw.tree(draw.PLAY, data, () => null)
      const boxes = await measure(p, root + '/pages/play/index', rows, '.gpill-hit,.fx-story__acts > .fx-story__act')
      assert.equal(boxes.length, 3)
      for (const [i, box] of boxes.entries()) {
        assert.ok(Math.min(box.width, box.height) >= 44, look + width + JSON.stringify(box))
        assert.ok(box.left >= (boxes[i - 1]?.right || 0) && box.right <= width)
      }
    }
  }
})

test('本局线索的确认按钮在小屏也能点到', async t => {
  const p = await open(t)
  const file = root + '/pages/playkit/components/list-sheet/index'
  for (const look of looks) {
    const rows = draw.tree(file, { show: true, _kind: look, _dice: true, _acts: [{ k: 0, t: '好的' }] },
      n => n.tag === 'proto-sheet' ? { data: {}, kids: {} } : null)
    const [ok] = await measure(p, file, rows, '.ls-go')
    assert.ok(Math.min(ok.width, ok.height) >= 44, look + JSON.stringify(ok))
  }
})
