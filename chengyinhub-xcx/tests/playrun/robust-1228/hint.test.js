'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { open, X, sleep } = require('../m7-q/kit.js')
const xml = fs.readFileSync(X + '/pages/playrun/components/q-shell/index.wxml', 'utf8')
const hint = xml.match(/class="qs__hint [^>]*bindtap="(\w+)"/)[1]

for (const dice of [false, true]) {
  test((dice ? '掷骰' : '普通') + '：连点提示马上返回，晚到的内容不消耗下一条', async t => {
    const w = await open({ dice, rolls: dice ? [15] : null,
      hints: [{ type: 'TEXT', text: '甲' }, { type: 'TEXT', text: '乙', cost: 1 }] })
    t.after(() => w.close())
    if (dice) {
      await w.opening()
      w.page._routeState.sessionId = '71' // 提示接口要求数字局号
    } else await w.enter()
    await w.start(1)
    await w.until(() => w.shell.data.data.hintOn, '提示可用')
    const send = w.app.sendRequest, pending = []
    w.app.sendRequest = r => r.url.endsWith('/use') ? pending.push(r) : send(r)
    w.shell[hint]()
    w.shell[hint]()
    await w.until(() => pending.length, '提示写入')
    w.page.onGameStageBack()
    assert.equal(pending.length, 1)
    send(pending[0])
    await w.until(() => w.srv.helps.length, '回执')
    await sleep(250)
    assert.equal(pending.length, 1)
    assert.deepEqual(w.srv.helps.map(x => Number(x.level)), [1])
    assert.equal(w.done.size, 0)
    assert.equal(w.page.data.helpPanel.busy, false)
  })
}
