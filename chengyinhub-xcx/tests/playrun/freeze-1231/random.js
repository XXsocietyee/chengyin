'use strict'
const assert = require('node:assert/strict')
const test = require('node:test')
const { route, sleep, looks } = require('./route')

const actions = ['滑', '点正文', '返回', '切后台', '进题滑动', '慢开题', '提示开关', '迟到提示', '连点到达', '转场切后台']
async function exercise(w, i, random) {
  const p = w.page, d = p.data
  if (i === 0) w.box.swipe(random(700) - 350)
  else if (i === 1) { w.box.swipe(-w.box.most()); p.onStoryTap({}); await sleep(3) }
  else if (i === 2) { p.openLeaveConfirm(); assert.ok(d.leavePop.show); p.closeLeaveConfirm() }
  else if (i === 3) { w.hide(); await sleep(5); w.show(); await sleep(25) }
  else {
    w.box.swipe(w.box.most())
    const send = w.app.sendRequest
    let release, hold
    w.app.sendRequest = r => {
      if (hold && r.url === '/api/play/help' && !release) {
        const reply = r.success
        r.success = v => { release = () => reply(v) }
      }
      return send(r)
    }
    if (i === 5) w.lag = 600 + random(800)
    w.tapCard()
    if (i === 8) w.tapCard()
    if (i === 4 || i === 9) {
      await w.until(() => p._quizNow?.sent, '已发给题壳')
      w.box.swipe(-100)
      w.shell?.onTouch()
      if (i === 9) { w.hide(); await sleep(10); w.show() }
    }
    await w.until(() => w.ph === 'play' && p._quizNow?.up, '第四站进题')
    assert.equal(p._quizNow.nodeId, '9004')
    assert.ok(d.quiz.lock && w.shell.data.on)
    w.lag = 0
    if (i === 6) {
      await w.until(() => w.shell.data.data.hintOn, '提示可用')
      w.shell.onHint()
      await w.until(() => w.shell._m.view().msg === '测试提示', '提示已开')
      w.shell.onTouch()
      assert.equal(w.shell._m.view().msg, '')
    }
    if (i === 7) {
      hold = true
      p.loadHelpLadder()
      await w.until(() => release, '扣住提示回包')
    }
    w.app.sendRequest = send
    w.shell.onClose()
    await w.until(() => w.scene === 'story' && !p._quizNow && !d.advancedPlay.show, '收题')
    if (i === 7) {
      // 新开题完成以后，才交付上次的帮助请求。
      w.tapCard()
      await w.until(() => w.ph === 'play' && p._quizNow?.up, '重开')
      assert.ok(await p.loadHelpLadder(), '后发先到')
      release()
      await sleep(20)
      w.shell.onClose()
      await w.until(() => w.scene === 'story' && !p._quizNow && !d.advancedPlay.show, '乱序后收题')
    }
    await sleep(50)
  }
  await w.check()
}
module.exports = look => [true, false].forEach(desk => {
  const seed = 123100 + 2 * looks.indexOf(look) + Number(desk)
  test(look + (desk ? ' 桌面' : ' 实地') + ' seed=' + seed, async t => {
    const w = await route(look, desk)
    t.after(() => w.close())
    let x = seed
    const random = n => ((x = (Math.imul(1664525, x) + 1013904223) >>> 0) >>> 8) % n
    const counts = actions.map(() => 0)
    for (let j = 0; j < 512; j++) {
      const a = random(24), i = a < 10 ? a : a % 4
      try { await exercise(w, i, random) } catch (err) {
        throw new Error('seed=' + seed + ' step=' + j + ' ' + actions[i], { cause: err })
      }
      counts[i]++
    }
    assert.ok(counts.every(Boolean))
    t.diagnostic(actions.map((a, i) => a + counts[i]).join(' '))
    await w.solve(4)
    assert.deepEqual(w.arrived, [1, 2, 3, 4])
  })
})
