'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const playSrc = fs.readFileSync(path.join(__dirname, '../../pages/play/index.js'), 'utf8')
const quizSrc = fs.readFileSync(path.join(__dirname, '../../pages/playrun/story/quiz.js'), 'utf8')

test('continueStoryGame(force) 在 dice.on && passed 时不因 playKit.readyForBase 晚到而丢弃 continueBase', () => {
  const m = /continueStoryGame\(([^)]*)\)\s*\{([\s\S]*?)\n  \},/.exec(playSrc)
  assert.ok(m, 'continueStoryGame not found')
  const fn = new Function(m[1], m[2])
  let called = 0
  const page = {
    selectComponent: () => ({ continueBase: () => { called += 1; return true } }),
    data: { playKit: { readyForBase: false } },
    _flowHoldKit: (f) => f(),
  }
  fn.call(page, false)
  assert.equal(called, 0, 'force=false with readyForBase=false must remain gated')
  fn.call(page, true)
  assert.equal(called, 1, 'force=true must delegate to game.continueBase()')
})

test('quiz.js _quizDone 调 continueStoryGame(true)，避免早于 readyForBase 时吞掉收题前进', () => {
  const m = /_quizDone\(q, p\)\s*\{([\s\S]*?)\n  \},/.exec(quizSrc)
  assert.ok(m, '_quizDone not found')
  assert.match(m[1], /this\.continueStoryGame\(true\)/, '_quizDone must pass force=true')
})
