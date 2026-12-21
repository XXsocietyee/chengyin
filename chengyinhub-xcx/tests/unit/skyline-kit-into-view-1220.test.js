'use strict'
/* 真机 z32/z33 Skyline(夜巡 st1 猜数字):就地开的内嵌玩法开在屏外下方,玩家得自己往下找。
 * Skyline 故事流 type="list" 不渲染屏外段,boundingClientRect 不回调 → liftSoon / liftAction 量不到就不滚;卡挂载后还会长高。
 * 钉住:Skyline 走 scroll-into-view(清空再设 chapter-kit-<id>),入场走完对准一次、挂载后再对两次,不依赖量尺寸;
 * 玩家碰过故事流 / 锚点换了 / 不再要就停;WebView 只对准一次、就地开仍走 liftSoon(原样)。
 * 官方:scroll-view scroll-into-view(developers.weixin.qq.com/miniprogram/dev/component/scroll-view.html)「值应为某子元素id」;type=list「只会渲染在屏节点」。
 * 实测(docs/delivery/skyline-evidence/sky-c-1220-kit-into-view.md):Skyline 下 scroll-into-view 到列表深处块内绝对定位锚点(top:-150px)可落准,带动画同样。 */
const test = require('node:test')
const assert = require('node:assert')
const fs = require('fs')
const path = require('path')
const kitAim = require('../../pages/play/utils/kit-aim.js')

function fakePage(data) {
  const calls = []
  const page = { data: Object.assign({ chapterFull: true, chEnter: '', chapterGameAnchor: '' }, data), setData(patch, cb) { calls.push(patch.chapterGameAnchor); Object.assign(this.data, patch); if (cb) cb() } }
  return { page, calls }
}
const aims = (calls) => calls.filter((a) => a === 'chapter-kit-7').length

test('Skyline:入场走完对准一次,挂载后按 SKY_AGAIN_MS 再对两次;量尺寸永不回调也照样对准', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { page, calls } = fakePage({ sky: true })
  // 屏外段量不到:查询永不回调(真机 z30/z31「不能立即回调」)
  const q = { select() { return q }, fields() { return q }, boundingClientRect() { return q }, exec() {} }
  page.createSelectorQuery = () => q
  kitAim.reaimWhenSettled(page, 'chapter-kit-7')
  t.mock.timers.tick(200)
  assert.strictEqual(aims(calls), 1)
  assert.deepStrictEqual(kitAim.SKY_AGAIN_MS, [600, 900])   // 间隔:挂载后约 0.6 s、1.5 s 各再对一次
  t.mock.timers.tick(600)
  assert.strictEqual(aims(calls), 2)
  t.mock.timers.tick(900)
  assert.strictEqual(aims(calls), 3)
  t.mock.timers.tick(3000)
  assert.strictEqual(aims(calls), 3, '只再对两次')
  assert.deepStrictEqual(calls, ['', 'chapter-kit-7', '', 'chapter-kit-7', '', 'chapter-kit-7'], '每次先清空再设(同值不会再对准)')
})

test('Skyline:玩家碰过故事流 / 锚点换成别处 / 不再要,后面的再对准都停', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] })
  const a = fakePage({ sky: true }); kitAim.reaimWhenSettled(a.page, 'chapter-kit-7')
  const b = fakePage({ sky: true }); kitAim.reaimWhenSettled(b.page, 'chapter-kit-7')
  let want = true
  const c = fakePage({ sky: true }); kitAim.reaimWhenSettled(c.page, 'chapter-kit-7', () => want)
  t.mock.timers.tick(200)
  a.page._storyTouchAt = Date.now() + 1
  b.page.data.chapterGameAnchor = 'chapter-kit-9'
  want = false
  t.mock.timers.tick(600); t.mock.timers.tick(900)
  assert.strictEqual(aims(a.calls), 1); assert.strictEqual(aims(b.calls), 1); assert.strictEqual(aims(c.calls), 1)
})

test('WebView:只对准一次(原样),不排 Skyline 的再对准', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { page, calls } = fakePage({ sky: false })
  kitAim.reaimWhenSettled(page, 'chapter-kit-7')
  t.mock.timers.tick(3000)
  assert.strictEqual(aims(calls), 1)
})

test('就地开的内嵌玩法:Skyline 改走 reaimWhenSettled 对准,WebView 仍是 liftSoon', () => {
  const src = fs.readFileSync(path.join(__dirname, '../../pages/play/index.js'), 'utf8')
  assert.match(src, /if \(this\.data\.sky\) kitAim\.reaimWhenSettled\(this, 'chapter-kit-' \+ this\._playKitNodeId, current\);\s*else kitAim\.liftSoon\(this, 'chapter-kit-' \+ this\._playKitNodeId\);/)
})
