'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { start, KINDS, onScreen } = require('../story-gate/kit.js')
const { createRequestClient } = require('../../../utils/transport/request-client.js')

// 保留故事页、题壳、advanced-game 和正式请求封装。在 wx.request 出口注入故障。
// 原故事夹具只用于驱动页面，落库次数另由后端集成测试核对。
for (const mode of ['连点切后台', '同包到两次', '已收丢响应', '未送达超时']) {
  test('确认两次：' + mode, async t => {
    const w = await start(t, { sky: false, kinds: ['choice'] })
    const send = w.app.sendRequest
    const writes = []
    let blocked = false
    const client = createRequestClient({
      getBaseUrl: () => '',
      getUserID: () => w.user,
      wxRequest(r) {
        const timeout = () => {
          const err = { errMsg: 'request:fail timeout' }
          r.fail(err)
          r.complete(err)
        }
        const reply = (data, statusCode = 200) => {
          const result = { statusCode, data }
          r.success(result)
          r.complete(result)
        }
        if (blocked) return setImmediate(timeout)
        const request = { ...r, success: reply, successStatusAbnormal: reply }
        if (r.url.endsWith('/advanced/action')) {
          writes.push(typeof r.data === 'string' ? JSON.parse(r.data) : structuredClone(r.data))
          if (writes.length === 1) {
            if (mode === '未送达超时') {
              blocked = true
              return setImmediate(timeout)
            }
            if (mode === '已收丢响应') {
              request.success = () => { blocked = true; timeout() }
            }
            if (mode === '同包到两次') send({ ...request, success: res => assert.equal(res.code, 200) })
          }
        }
        return send(request)
      }
    })
    w.app.sendRequest = r => client.send(r)
    w.page.goStop(9001)
    await w.until(w.can, '打开题目')
    w.frames.length = 0
    w.asked.length = 0
    w.answer(KINDS.choice.right)
    w.answer(KINDS.choice.right)
    if (mode === '连点切后台') {
      w.hide()
      await w.until(() => w.srv.sessions[9001].version === 2, '后台收到判题')
      w.show()
    }
    if (mode === '已收丢响应' || mode === '未送达超时') {
      await w.until(() => w.shell?.data.st.off, '能主动重试')
      assert.equal(w.srv.sessions[9001].version, mode === '已收丢响应' ? 2 : 1)
      blocked = false
      w.shell.onRetry()
      w.shell.onRetry()
    }
    await w.until(() => w.ph === 'read', '收到判题，可继续')
    assert.equal(onScreen(w), 'quiz')
    assert.ok(!w.game.data.acting && !w.shell.data.st.off)
    assert.ok(writes[0].idempotencyKey)
    for (const body of writes) assert.deepEqual(body, writes[0])
    if (mode === '连点切后台' || mode === '同包到两次') assert.equal(writes.length, 1)
    else assert.ok(writes.length >= 2)
    assert.equal(w.srv.sent.filter(([op]) => op === 'action').length, mode === '未送达超时' || mode === '连点切后台' ? 1 : 2)
    assert.equal(w.srv.sessions[9001].state.choice.attempts, 1)
    assert.equal(w.srv.sessions[9001].version, 2)
    await w.go()
    await w.until(() => w.count() === 1 && !w.shell, '能回正文')
    assert.equal(w.posts.length, 1)
    assert.ok(w.frames.every(f => !f.old), '没有叠上旧题面或站点卡')
    assert.deepEqual(w.asked, [])
  })
}
