'use strict'
// 一种题从打开走到下一站也打开：两种主题走同一串
const assert = require('node:assert/strict')
const { open, KINDS } = require('./kit.js')

module.exports = async function walk(t, kind, dice) {
  const w = await open({ kinds: [kind], dice, rolls: dice ? [15] : null }); t.after(() => w.close())
  if (dice) await w.opening(); else await w.enter()
  await w.start(1)
  const inline = kind === 'story'
  assert.equal(w.kit.quiz, inline ? 'told' : 'on'); assert.equal(w.old(), false, '旧面板也出来了'); assert.equal(w.kit.card || w.kit.pop, false)
  assert.equal(!!w.root, !dice && !inline, dice ? '掷骰的主题走总控里那一个' : '没掷骰走页面根上那一个')
  if (dice) assert.equal(w.scene, inline ? 'story' : 'quiz')
  if (inline) { assert.equal(w.shell, null); assert.equal(w.page.data.quiz.veil, false) }
  else await w.until(() => w.page.data.quiz.veil, '故事收起')
  const step = w.step; assert.equal(step, !!{ spell: 1, order: 1, match: 1, sorting: 1 }[kind], '这四种题掷不掷骰都逐项判')
  const acts = () => w.srv.sent.filter((x) => x[0] === 'action').length, n0 = acts()
  if (kind === 'story') { await w.give(kind, false); assert.equal(w.kit.told.prev.length, 1); assert.ok(w.kit.kit.writable, '还有下一步') } else {
    await w.give(kind, false); assert.equal(w.ph, 'play'); assert.equal(w.done.size, 0)
    if (step) assert.equal(acts(), n0, '逐项判的不走整份那条')
  }
  await w.give(kind, true); await w.go()
  assert.equal(acts() - n0, step ? 1 : 2, '交题次数不对')
  await w.until(() => !w.page.data.quiz.veil, '故事回来'); await w.until(() => w.done.has(1) && w.page.data.nodes[0].done, '这一站走完'); await w.at(2)
  assert.equal(w.kit.kit, null); assert.deepEqual(w.verdicts, [], '弹了旧的判定框'); assert.equal(w.page.data.dice.on, dice)
  if (dice) await w.until(() => w.scene === 'story' && w.run.road.now === 2, '骰子那边也走到第二站')
  await w.start(2); assert.equal(inline ? w.kit.told.node : w.page._quizNow.nodeId, '9002')
}
module.exports.KINDS = Object.keys(KINDS)
