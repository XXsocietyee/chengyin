'use strict'
// 按返回（左上角、左边缘侧滑、安卓返回键）先回故事：真故事页 + 真总控。只有在故事里再按，才问要不要离开。
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path')
const { open, sleep, X } = require('./kit.js')
const leaving = (w) => !!w.page.data.leavePop.show

test('开局按返回：还没有故事可回，直接离开，正文不露；再进接着掷', async (t) => {
  const w = await open({ rolls: [15, 19, 18] }); t.after(() => w.close()); await w.enter(); await w.until(() => w.scene === 'open', '开局')
  let left = 0; w.page.goBackDetail = () => { left += 1 }
  w.page.openLeaveConfirm(); assert.deepEqual([left, leaving(w), w.page.data.chapterParas.length, w.page.data.order], [1, false, 0, 'dice'])
})
