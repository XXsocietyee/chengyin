'use strict'
// 第 7 条：骰子露出来满 700 毫秒才算看见（网页 run.js:54）
const test = require('node:test'), assert = require('node:assert/strict')
const { rig, states } = require('./rig.js')

test('700 毫秒以前不发；到点发一次', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] })
  const r = rig('story-die', states['mid-idle']); r.see(1)
  t.mock.timers.tick(699); assert.equal(r.count('mid-seen'), 0)
  t.mock.timers.tick(1); assert.equal(r.count('mid-seen'), 1)
  r.see(0); r.see(1); t.mock.timers.tick(9000); assert.equal(r.count('mid-seen'), 1)
})
test('不到 700 毫秒就点了、掷完了、离开了：都不发', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] })
  const a = rig('story-die', states['mid-idle']); a.see(1); t.mock.timers.tick(300); a.c.onOpen(); t.mock.timers.tick(5000)
  assert.equal(a.count('open-roll'), 1); assert.equal(a.count('mid-seen'), 0)
  const b = rig('story-die', states['mid-idle']); b.see(1); t.mock.timers.tick(300); b.give(states['mid-lose']); t.mock.timers.tick(5000); assert.equal(b.count('mid-seen'), 0)
  const c = rig('story-die', states['mid-idle']); c.see(1); t.mock.timers.tick(300); c.life('detached'); t.mock.timers.tick(5000); assert.equal(c.count('mid-seen'), 0)
})
