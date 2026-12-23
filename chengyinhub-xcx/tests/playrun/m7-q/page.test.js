'use strict'
const test = require('node:test'), assert = require('node:assert/strict')
const { open, KINDS, sleep } = require('./kit.js')

test('不掷骰 choice', async (t) => {
  const w = await open({ kinds: ['choice'] }); t.after(() => w.close()); await w.enter()
  await w.start(1); assert.equal(w.kit.quiz, 'on')
  w.answer(KINDS.choice.wrong); await w.until(() => w.kit.kit.attempts === 1 && w.ph === 'play', '答错回到能动', 6000)
  w.answer(KINDS.choice.right); await w.go()
  await w.until(() => w.done.has(1), '走完'); await w.until(() => !w.kit.kit, '回故事')
  await w.start(2)
})
