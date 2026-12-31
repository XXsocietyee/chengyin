'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { open, sleep } = require('../story-page/kit')

for (const [label, count, carol] of [
  ['没有路线状态', 0, false], ['旧局中途缺少版本号和外观', 2, false],
  ['旧局已结束', 8, false], ['颂歌误带掷骰配置', 1, true], ['颂歌已结束', 8, true]
]) {
  test(label + '，恢复站序，不启用掷骰', async t => {
    const done = new Set(Array.from({ length: count }, (_, i) => i + 1))
    const w = await open({ topic: 9, dice: false, done, body(d) {
      delete d.look
      if (!count) delete d.routeState
      else delete d.routeState.version
      if (carol) {
        d.carol = true
        d.diceRun = { enabled: true, v: 1 }
      }
    } })
    t.after(() => w.close())
    await w.enter()
    const d = w.page.data
    await w.until(() => !d.loading && d.total === 8 && (count === 8 ? d.allDone : d.chapterFull), '恢复对应章节或结局')
    await sleep(500)
    assert.equal(d.doneCount, count)
    assert.equal(d.nodes.filter(n => n.done).length, count)
    assert.equal(d.allDone, count === 8)
    if (count < 8) assert.equal(String(d.nextNode.nodeId), String(9001 + count))
    if (carol) {
      assert.equal(d.carol, true)
      assert.ok(!d.modern && !d.pass?.on)
      assert.deepEqual(d.themeBagTabs.map(tab => tab.key), ['items', 'clues', 'game'])
    } else if (count === 8) assert.ok(d.pass?.on)
    assert.equal(d.dice.on, false)
    assert.equal(w.stage.c, null)
    assert.deepEqual(w.log.filter(s => s.includes('/api/play/check/run/')), [])
  })
}
