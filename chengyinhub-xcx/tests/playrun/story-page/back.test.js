'use strict'
// 按返回（左上角、左边缘侧滑、安卓返回键）先回故事：真故事页 + 真总控。只有在故事里再按，才问要不要离开。
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path')
const { open, sleep, X } = require('./kit.js')
const leaving = (w) => !!w.page.data.leavePop.show

test('开局按返回：还没有故事可回，照旧问要不要离开，正文不露；留下来接着掷', async (t) => {
  const w = await open({ rolls: [15, 19, 18] }); t.after(() => w.close()); await w.enter(); await w.until(() => w.scene === 'open', '开局')
  w.page.openLeaveConfirm(); assert.equal(leaving(w), true); assert.equal(w.scene, 'open'); assert.equal(w.page.data.chapterParas.length, 0); assert.equal(w.page.data.order, 'dice')
  await w.tap('run-duel'); await w.until(() => w.run.start, '掷出')
})
