'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { open } = require('../m7-q/kit.js')
const resume = require('../../../pages/play/utils/story-resume.js')

for (const dice of [true, false]) {
  test((dice ? '掷骰' : '普通') + '：从故事页打开题，外壳收到当前账号和局号对应的草稿键', async t => {
    const w = await open({ dice, rolls: [15] })
    t.after(() => w.close())
    if (dice) await w.opening()
    else await w.enter()
    // 测试服替身的掷骰局号有字母，路线接口实际返回纯数字。
    if (dice) w.page._routeState.sessionId = '71'
    await w.start(1)
    const scope = w.page._runSessionScope()
    assert.ok(scope.memberId && scope.routeSessionId)
    assert.equal(w.shell.data.data.draftKey, resume.questionKey(scope))
    assert.ok(w.shell._draft)
  })
}
