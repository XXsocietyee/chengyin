'use strict'
const { test } = require('node:test')
const assert = require('node:assert/strict')
const H = require('../../helpers/route-playthrough-page.js')

const store = H.installGlobals()
const config = H.loadPageConfig()
const resume = require('../../../pages/play/utils/story-resume.js')

function enter(t, style, dice, at, kind) {
  store.clear()
  const p = H.makePage(config, { topicId: 1, kind })
  p._look = { style, palette: 'DEFAULT', dice }
  const nodes = [1, 2, 3].map(id => ({ nodeId: id, chapterId: id, done: id < at }))
  const cards = nodes.map(({ nodeId: id }) => ({
    id, blocks: [{ type: 'text', content: String(id) }, { type: 'node', nodeId: id, locationRequired: false }]
  }))
  Object.assign(p.data, {
    lookOn: true, order: p.data.carol ? '' : 'gate', nodes, doneCount: at - 1, nextNode: nodes[at - 1],
    chapterCards: [{ id: -1, opening: true }, ...cards], chapter: cards[at - 1]
  })
  p.data.dice.on = dice
  p._bootDone(nodes)
  p._orderCover = () => {} // 内存页不量封面组件
  if (kind === 'held') p._leadHolds = () => true
  t.after(() => { clearTimeout(p._bgmSoonT); p._playDisposed = true })
  p.openChapterFull()
  return p
}

for (const style of ['STARDUST', 'PAPER', 'SURVIVAL', 'CYBER']) {
  for (const dice of [false, true]) {
    test(style + (dice ? ' 掷骰' : ' 普通') + '：列表进入首章保留开场，续章直接读到待操作站', t => {
      const first = enter(t, style, dice, 1)
      assert.equal(first.data.chapterGate.show, true)
      assert.equal(first.data.chapterGate.look.style, style)
      for (const at of [2, 3]) {
        const p = enter(t, style, dice, at)
        for (let i = 0; i < 2; i++) {
          if (i) p.openChapterFull()
          assert.equal(p.data.chapterGate.show, false)
          assert.equal(p.data.order, 'read')
          assert.ok(p.data.chapterParas.some(row => row.kind === 'text' && row.text === String(at)))
          assert.ok(p.data.chapterParas.some(row => row.kind === 'game' && row.nodeId === at))
          assert.equal(p.data.nextNode.done, false)
          assert.deepEqual(resume.read(p._runSessionScope()).gates || [], [])
          assert.deepEqual(p.arrivals, [])
          assert.deepEqual(p.serverLog, [])
        }
      }
    })
  }
}

test('颂歌仍出原章门，带领场等放行', t => {
  assert.equal(enter(t, 'STARDUST', false, 2, 'carol').data.chapterGate.show, true)
  const gate = enter(t, 'PAPER', true, 2, 'held').data.chapterGate
  assert.ok(gate.show && gate.held)
})
