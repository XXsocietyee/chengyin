'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { open, X, sleep, KINDS } = require('../m7-q/kit.js')
const shell = fs.readFileSync(X + '/pages/playrun/components/q-shell/index.wxml', 'utf8')
const close = shell.match(/class="qs__back"[^>]*bindtap="(\w+)"/)[1]
const retry = shell.match(/class="qs__retry"[^>]*bindtap="(\w+)"/)[1]
const card = fs.readFileSync(X + '/pages/play/dice-card.wxml', 'utf8')
const tap = card.match(/class="dc-go dc-action"[^>]*catchtap="(\w+)"/)[1]

for (const style of ['paper', 'cyber', 'survival', 'stardust']) test(style + ' 普通站开题返回，再进断网，切后台后补交', async t => {
  const w = await open({ dice: false, look: { style: style.toUpperCase() }, lookClass: 'look--' + style })
  t.after(() => w.close())
  const p = w.page, d = p.data
  p._playMember = () => 'walk'   // 与 route-playthrough-page 的固定玩家一致
  await w.enter()
  await w.at(1)
  const play = async () => {
    await w.until(() => d.order === 'read' && !d.chapterGate.show && !d.chEnter && !d.quiz.veil, '第一站')
    await sleep(220)
    p[tap]({ type: 'tap', currentTarget: { dataset: { ch: d.chapter.id, nodeid: d.nextNode.nodeId } } })
    await w.until(() => w.ph === 'play' && d.quiz.veil, '题已接住正文')
    assert.equal(w.old(), false)
  }
  await play()
  w.shell[close]()
  await w.at(1)
  assert.equal(w.done.size, 0)
  await play()
  const cut = []
  w.srv.cut = r => {
    if (!r.url.endsWith('/action')) return false
    cut.push(JSON.parse(r.data))
    return true
  }
  w.answer(KINDS.choice.right)
  await w.until(() => w.ph === 'off', '可重交')
  w.hide()
  await sleep(100)
  w.show()
  await sleep(150)
  assert.equal(w.done.size, 0)
  assert.equal(w.ph, 'off')
  w.srv.cut = () => false
  w.shell[retry]()
  await w.go()
  await w.until(() => w.done.has(1) && d.nodes[0].done, '完成原站')
  await w.at(2)
  assert.deepEqual(w.arrived, [1])
  assert.deepEqual(w.srv.sent.filter(x => x[0] === 'action').map(x => x[1]), [cut[0]])
  assert.equal(d.dice.on, false)
  assert.equal(d.dice.look, style)
})
