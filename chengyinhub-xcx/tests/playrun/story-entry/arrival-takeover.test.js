'use strict'
const test = require('node:test'), assert = require('node:assert/strict')
const { start, desk } = require('../story-gate/kit.js')

for (const fault of ['路线拒绝', '路线抛错', '定位未回', '到站提前返回', '旧局迟回']) {
  test(fault + '：下一站照常提交、继续和返回', async t => {
    const w = await start(t, { say: desk }), p = w.page
    const first = p.data.nodes[0], here = p._quizHere, refresh = p.refreshRouteState, arrive = p.arrive
    let release, entered = false
    p._quizHere = (_, cb) => cb(true)
    if (fault === '定位未回') p._quizHere = () => { entered = true }
    else if (fault === '到站提前返回') p.arrive = () => { entered = true }
    else p.refreshRouteState = () => {
      entered = true
      if (fault === '路线抛错') throw new Error('读路线失败')
      if (fault === '路线拒绝') return Promise.reject(new Error('读路线失败'))
      return new Promise(resolve => { release = resolve })
    }
    const run = p._serverRunKey
    if (fault === '旧局迟回') p._serverRunKey = '9999999'
    p._quizPost(first, () => true)
    await w.until(() => entered, '第一站开始预检')
    const pending = fault === '定位未回' || fault === '旧局迟回'
    if (!pending) await w.until(() => !p._quizJob && !p._quizSent, '失败时释放到站任务')
    p._quizHere = here; p.refreshRouteState = refresh; p.arrive = arrive
    p._serverRunKey = run
    // 队友已经完成第一站；换局则先验证同站号能被新局接手。
    if (release) {
      let next
      p._quizHere = (_, cb) => { next = cb }
      p._quizPost(first, () => true)
      assert.ok(next, '新局同一站被旧局拦住')
      const once = next
      p._quizPost(first, () => true)
      assert.equal(next, once, '同局同站不能再启动一次定位')
      release(true)
      await Promise.resolve()
      assert.equal(p._quizSent, '9001')
      next(false)
      p._quizHere = here
    }
    await w.stop('choice')
    await w.ready(2)
    assert.equal(p.goStop(9002), true)
    await w.until(w.can, '第二题')
    await w.give('choice', true)
    await w.until(() => w.posts.length === 1, '第二站判对即交')
    assert.equal(w.posts[0].nodeId, 9002)
    await w.go()
    await w.until(() => w.count() === 2, '2/8')
    await w.ready(3)
    assert.equal(p.goStop(9003), true)
    await w.until(w.can, '第三题')
    p.onGameStageBack()
    await w.until(() => !w.can() && w.up().seat, '返回故事')
    assert.equal(w.posts.length, 1)
  })
}
