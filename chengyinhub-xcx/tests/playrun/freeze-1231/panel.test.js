'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { route, sleep } = require('./route')

test('城市桌面，第四站滑动后空闲 100 秒，提示面板与返回、确认交错', async t => {
  const w = await route('cyber', true)
  t.after(() => w.close())
  const p = w.page, d = p.data
  const open = async () => {
    w.tapCard()
    w.box.swipe(-120)
    await w.until(() => w.ph === 'play' && p._quizNow?.up && w.shell.data.data.hintOn, '第四站题面')
    await p.openHelpPanel()
    assert.ok(d.helpPanel.show)
    assert.equal(String(d.helpPanel.nodeId), '9004')
  }
  w.tapCard()
  w.box.swipe(-120)
  await w.until(() => w.ph === 'play' && p._quizNow?.up, '开题')
  const at = Date.now()
  await sleep(10010)
  assert.ok(Date.now() - at >= 100000)
  assert.equal(w.ph, 'play')
  w.shell.onClose()
  await w.until(() => w.scene === 'story' && !p._quizNow && !d.advancedPlay.show && !w.shell?.data.on, '返回故事并完成题壳退场')
  await w.check()
  await open()
  w.shell.onClose()
  await w.until(() => w.scene === 'story' && !p._quizNow, '收题')
  const afterBack = d.helpPanel.show
  await open()
  // 模拟已经送出的确认与弹窗显示交错，触发正常判题和收题。
  await w.give('choice', true)
  await w.go()
  await w.until(() => w.done.has(4) && d.nodes[3].done, '第四站已保存')
  await sleep(180)
  assert.deepEqual([afterBack, d.helpPanel.show], [false, false])
  assert.deepEqual(w.arrived, [1, 2, 3, 4])
})
