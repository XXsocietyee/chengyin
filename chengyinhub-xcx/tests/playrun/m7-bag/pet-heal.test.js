'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const { open, opening } = require('./kit.js')
const flow = require('../../../pages/playrun/components/run-stage/engine/flow.js')

test('归零后退出恢复球，从宠物背包再进球，恢复后回故事', async (t) => {
  const w = await open({ rolls: [15] })
  t.after(() => w.close())
  const p = w.page
  const tap = (key) => p.onDicePet({ currentTarget: { dataset: { do: key } } })
  await opening(w)
  for (let i = w.run.stat.hp; i > 0; i--) w.call('GET', '/dev/wrong', { stop: 1, kind: 'choice' })
  p._diceStopped()
  await w.until(() => w.scene === 'ball', '归零自动进球')
  w.stage.c.tell('back')
  await w.until(() => w.scene === 'story', '退回故事')

  tap('open')
  await w.until(() => w.scene === 'pet' && p.data.dice.bar && !p.data.storyMap, '宠物顶栏')
  tap('bag')
  await w.until(() => p.data.kitReady && p.data.themeBackpackOpen && !p.data.themeBagBusy, '背包可操作')
  assert.ok(p.data.themeBag.healRow)
  assert.equal(w.press('HEAL'), true)
  assert.equal(p.data.themeBackpackOpen, false)
  assert.equal(w.scene, 'ball')
  assert.ok(w.stage.c.data.d['run-ball'])
  assert.ok(!w.stage.c.data.d['run-pet-mode'])
  assert.ok(!p.data.dice.bar)
  assert.equal(w.run.stat.hp, 0)
  assert.equal(w.op('heal'), 0)

  await w.tap('run-ball')
  await w.until(() => w.scene === 'story' && !w.run.zero.length, '恢复后回故事')
  assert.equal(w.op('heal'), 1)
  assert.ok(w.run.stat.hp > 0)
  assert.equal(p.data.themeBag.healRow, null)
  tap('open')
  await w.until(() => w.scene === 'pet', '再次进入宠物模式')
  tap('bag')
  await w.until(() => p.data.themeBackpackOpen && !p.data.themeBagBusy, '恢复后背包可操作')
  assert.equal(w.press('HEAL'), false)
})

test('体力归零且不自动弹球，宠物背包只交接一次，返回中和已恢复时不接管', () => {
  const run = {
    enabled: true, phase: 'PLAY', stateVersion: 1, road: { now: 1 }, place: { noBall: [1] },
    stat: { hp: 3, sta: 0, luck: 1 }, zero: ['sta'], heals: { hp: 0, sta: 0 }
  }
  const page = (state, name) => flow.next(state, { type: 'page', name })
  const story = flow.next(flow.create(), { type: 'run', run })
  assert.equal(story.view.scene, 'story')
  const pet = page(story.state, 'pet-open').state
  const ball = page(pet, 'heal')
  assert.equal(ball.view.scene, 'ball')
  assert.deepEqual(ball.tell, [{ type: 'pet-done', payload: {} }])
  assert.equal(ball.ask, null)

  const leaving = page(pet, 'back').state
  const restored = flow.next(pet, { type: 'run', run: {
    ...run, stateVersion: 2, stat: { ...run.stat, sta: 1 }, zero: []
  } }).state
  for (const state of [ball.state, leaving, restored]) {
    const retry = page(state, 'heal')
    assert.equal(retry.state.visit, state.visit)
    assert.equal(retry.view.scene, state.scene)
    assert.deepEqual(retry.tell, [])
    assert.equal(retry.ask, null)
  }
})
