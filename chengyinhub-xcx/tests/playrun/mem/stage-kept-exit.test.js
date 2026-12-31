'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { open, X } = require('../story-gate/kit.js')
const xml = name => fs.readFileSync(X + '/pages/' + name + '.wxml', 'utf8')
const go = xml('play/dice-card').match(/class="dc-go dc-action"[^>]*catchtap="(\w+)"/)[1]
const back = xml('playrun/components/q-shell/index').match(/class="qs__back"[^>]*bindtap="(\w+)"/)[1]
const leave = xml('play/index').match(/class="rd-back [^>]*bindtap="(\w+)"/)[1]
const confirm = xml('play/index').match(/<proto-pop [^>]*leavePop\.show[^>]*bind:action="(\w+)"/)[1]

test('第二站收题保留壳，退故事停舞台时就拆，不等父节点销毁', async t => {
  const w = await open({ kinds: ['choice', 'match'], look: { style: 'SURVIVAL', palette: 'DEFAULT' }, lookClass: 'look--survival look-dice' })
  const p = w.page, d = p.data
  t.after(() => { if (!p._playDisposed) w.close(); w.stage.c?.gone() })
  await w.opening()
  await w.ready(1)
  await w.stop()
  await w.ready(2)
  await w.until(() => w.scene === 'story' && d.chapterFull && w.up().seat, '第二站正文和站卡')
  assert.equal(w.count(), 1)
  const stage = w.stage.c, card = d.dice.cards[d.dice.seat.id]
  assert.equal(card.id, d.nextNode.nodeId)
  assert.ok(stage.selectComponent('#pet'))
  assert.ok(!stage.selectComponent('#run-feel'))
  const first = stage.selectComponent('#q-shell')
  assert.ok(first.live && !first.data.on && !first.data.rolling)
  assert.equal(first._m.view().ph, 'closed')
  assert.equal(stage.data.d['q-shell'], undefined)
  p[go]({ currentTarget: { dataset: { nodeid: card.id, ch: card.ch } } })
  await w.until(w.can, '第二题')
  const shell = stage.selectComponent('#q-shell'), feel = stage.selectComponent('#run-feel')
  assert.equal(shell, first)
  assert.ok(shell.live && feel.live)
  shell[back]()
  await w.until(() => w.scene === 'story' && !w.kit.quiz && !shell.data.on && !feel.live, '收题')
  assert.equal(stage.selectComponent('#q-shell'), shell)
  assert.equal(shell.live, true)
  assert.equal(feel._p, null)
  assert.equal(feel._ck, null)
  assert.equal(feel._cv, null)
  const pet = stage.selectComponent('#pet')
  assert.ok(pet.live)
  let left = false
  const navigate = wx.navigateBack, stack = global.getCurrentPages
  t.after(() => { wx.navigateBack = navigate; global.getCurrentPages = stack })
  wx.navigateBack = () => { left = true }
  global.getCurrentPages = () => [{}, p]
  p[leave]()
  assert.ok(d.leavePop.show)
  p[confirm]({ detail: d.leavePop.acts.find(a => a.value === 1) })
  await w.until(() => left, '确认退出')
  p.onUnload()
  assert.equal(pet.live, false)
  assert.equal(pet._stage, null)
  assert.equal(stage.live, true)
  assert.equal(shell.live, false, '舞台已停，旧壳仍挂着')
  assert.ok(!stage.selectComponent('#q-shell'))
  assert.equal(shell._ready, false)
})
