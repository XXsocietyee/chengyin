'use strict'
/* 业主 12-09 两次截图:故事流里的玩法卡(选项问答等)停在顶栏 / 雷达底下。
 * 原因:对准 chapter-kit-<id> 时章首入场(chEnter)还没走完,版面带偏移,滚过头;固定 1200ms 再对准赶不上约 3 秒的入场。
 * 钉住:入场期间不对准,入场结束后清空再设同一个锚点;锚点换了 / 页面关了就不动。 */
const test = require('node:test')
const assert = require('node:assert')
const { reaimWhenSettled } = require('../../pages/play/utils/kit-aim.js')

function fakePage(data) {
  const calls = []
  const page = { data: Object.assign({ chapterFull: true, chEnter: 'hold', chapterGameAnchor: 'chapter-kit-7' }, data), setData(patch, cb) { calls.push(Object.assign({}, patch)); Object.assign(this.data, patch); if (cb) cb() } }
  return { page, calls }
}

test('入场期间不对准,入场结束后对准同一个锚点', async () => {
  const { page, calls } = fakePage()
  reaimWhenSettled(page, 'chapter-kit-7')
  await new Promise((r) => setTimeout(r, 450))
  assert.strictEqual(calls.length, 0, '入场还在走,不该动锚点')
  page.data.chEnter = ''
  await new Promise((r) => setTimeout(r, 300))
  assert.deepStrictEqual(calls.map((c) => c.chapterGameAnchor), ['', 'chapter-kit-7'])
})

test('锚点已换成别处、故事流关了、或玩家碰过故事流,不再对准', async () => {
  const a = fakePage({ chEnter: '' }); reaimWhenSettled(a.page, 'chapter-kit-7'); a.page.data.chapterGameAnchor = 'chapter-kit-9'
  const b = fakePage({ chEnter: '' }); reaimWhenSettled(b.page, 'chapter-kit-7'); b.page.data.chapterFull = false
  const c = fakePage({ chEnter: '' }); reaimWhenSettled(c.page, 'chapter-kit-7'); c.page._storyTouchAt = Date.now() + 1
  await new Promise((r) => setTimeout(r, 300))
  assert.strictEqual(a.calls.length, 0); assert.strictEqual(b.calls.length, 0); assert.strictEqual(c.calls.length, 0)
})

test('对准自己引起的滚动把锚点清空后,入场结束照样再对准', async () => {
  const { page, calls } = fakePage()
  reaimWhenSettled(page, 'chapter-kit-7')
  page.data.chapterGameAnchor = ''   // onStoryScroll 清空
  page.data.chEnter = ''
  await new Promise((r) => setTimeout(r, 300))
  assert.deepStrictEqual(calls.map((c) => c.chapterGameAnchor), ['', 'chapter-kit-7'])
})

test('三条对准路径都接了入场后再对准', () => {
  const fs = require('fs'); const path = require('path'); const R = path.join(__dirname, '../..')
  for (const f of ['pages/play/index.js', 'pages/play/utils/story-kit-card.js', 'pages/play/utils/r5-player-runtime.js']) {
    assert.ok(/kitAim\.reaimWhenSettled\(/.test(fs.readFileSync(path.join(R, f), 'utf8')), f)
  }
})
