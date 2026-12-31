'use strict'
const test = require('node:test'), assert = require('node:assert/strict')
const { start, desk } = require('../story-gate/kit.js')

for (const look of ['stardust', 'paper', 'survival', 'cyber']) {
  for (const mode of ['桌面', '实地']) {
    for (const lag of [150, 2000, '丢包', '迟回']) test(`${look} ${mode} ${lag}：继续一亮就点，第一站只交一次`, async t => {
      const w = await start(t, { at: 'lat', say: mode === '桌面' ? desk : () => true,
        look: { style: look.toUpperCase(), palette: 'DEFAULT' }, lookClass: 'look--' + look + ' look-dice' })
      const p = w.page, d = p.data, send = w.app.sendRequest
      assert.equal(p.goStop(9001), true)
      await w.until(w.can, '第一题')
      let release, receipt
      w.app.sendRequest = r => {
        if (r.url === '/api/play/action-receipt') receipt = r.data
        if (r.url === '/api/play/arrive' && typeof lag === 'string') {
          const success = r.success
          r.success = res => { release = () => lag === '丢包' ? r.fail({ errMsg: 'request:fail' }) : success(res) }
        }
        send(r)
      }
      if (typeof lag === 'number') w.lag = lag // 夹具按页面时钟延迟路线读取、动作上下文和到站响应
      await w.give('choice', true)
      // 无画布的夹具里，按答题组件的回执立即报收场，不等动画兜底计时器。
      if (w.ph === 'right') w.shell.onSettle({ detail: { seq: w.shell.data.receipt.seq } })
      await w.go()
      if (typeof lag === 'string') {
        await w.until(() => release && w.scene === 'story', '回故事才交付响应')
        assert.equal(w.count(), 0)
        release()
        if (lag === '丢包') {
          await w.until(() => p._arrivalWriteUnknown && !p._arrivalWriteInFlight, '待核对')
          p.verifyArrivalWrite()
        }
      }
      await w.until(() => w.count() === 1, '1/8')
      await w.ready(2)
      assert.equal(w.posts.length, 1)
      assert.equal(w.posts[0].nodeId, 9001)
      assert.equal(w.posts[0].startMode === 'DESK', mode === '桌面')
      if (lag === '丢包') assert.equal(receipt.routeActionId, w.posts[0].routeActionId)
      assert.ok(d.dice.slip || !d.dice.lock && !(d.quiz.lock && d.playKit.quiz && d.playKit.show))
      p.onChapterScroll({ detail: { scrollTop: 123 } })
      assert.equal(p._storyTop, 123)
      assert.equal(p.goStop(9002), true)
      await w.until(w.can, '第二题')
      p.onGameStageBack()
      await w.until(() => !w.can() && w.up().seat, '返回故事')
      assert.equal(w.count(), 1)
      assert.equal(w.posts.length, 1)
    })
  }
}

test('收题时仍在读路线，换局后旧站不能交到新局', async t => {
  const w = await start(t, { say: desk }), p = w.page, send = w.app.sendRequest
  let release
  p.goStop(9001)
  await w.until(w.can, '第一题')
  w.app.sendRequest = r => {
    if (r.url !== '/api/play/route-state') return send(r)
    send({ ...r, success: result => { release = () => r.success(result) } })
  }
  await w.give('choice', true)
  await w.go()
  await w.until(() => release && w.scene === 'story', '原局路线迟回')
  p._routeState = { ...p._routeState, sessionId: '9999999' }
  release()
  await w.until(() => !p._quizJob, '旧任务结束')
  assert.equal(w.posts.length, 0)
  assert.equal(w.count(), 0)
  assert.equal(p._routeState.sessionId, '9999999')
})
