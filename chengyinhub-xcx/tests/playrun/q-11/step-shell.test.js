'use strict'
// 真机对照 diceOff=shell：做完一题题壳不拆。同一个壳接着开第二题，画的要和新壳开的一样；空着时照旧拆
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path'), X = path.join(__dirname, '../../..')
const { phone } = require('../feel/phone.js')
const wait = async (P) => { for (let i = 0; i < 80 && !P.s.data.kind; i += 1) await P.go(50); await P.go(4000) }
for (const [first, second] of [['match', 'spell'], ['spell', 'order'], ['order', 'match']]) test(`${first} 关掉再开 ${second}：同一个壳，看到的和新壳一样；关掉以后里面拆干净`, async () => {
  const g = { diceOff: 'shell' }, was = global.getApp; global.getApp = () => ({ globalData: g }); let a, b
  try {
    const P = phone(16); try { P.open(first, null, 'stardust', {}); await wait(P); const s = P.s; P.kidInk = false; s.setProps({ show: false, data: {} }); await P.go(2500); assert.equal(s.data.on, false, '关了还开着'); assert.equal(P.kid(), null); assert.ok([...P.live].every((c) => c.tag === '离屏'), '还有画布没缩'); assert.equal(P.gpu.size, 0, '显卡上的东西没还完')
      const mt = P.env.mount; P.env.mount = () => s; P.open(second, null, 'stardust', {}); P.env.mount = mt; s.setProps(P.props()); await wait(P); assert.equal(g.offHit.shell, 1, '没记上'); a = [s.data.kind, s.data.phase, JSON.stringify(s.data.q), JSON.stringify(s.data.f), s.data.entering, s.data.leaving, JSON.stringify(s.data.st)] } finally { P.free() }
    const F = phone(16); try { F.open(second, null, 'stardust', {}); await wait(F); b = [F.s.data.kind, F.s.data.phase, JSON.stringify(F.s.data.q), JSON.stringify(F.s.data.f), F.s.data.entering, F.s.data.leaving, JSON.stringify(F.s.data.st)] } finally { F.free() }
    assert.deepEqual(a, b)
  } finally { global.getApp = was }
})
test('页面收题：空着时做完就拆；写了 shell 只在开了掷骰、真做完时留着', () => {
  const m = require(path.join(X, 'pages/play/utils/play-quiz.js')), M = typeof m.methods === 'function' ? m.methods({}) : m.methods, was = global.getApp
  const drop = (off, dice, q) => { global.getApp = () => ({ globalData: { diceOff: off } }); const p = Object.assign({ data: { dice: { on: dice }, quiz: { data: {}, show: true } }, _quizNow: q, _quizSeatNow() {}, setData(x) { this.out = x.quiz } }); M._quizDrop.call(p); return !!p.out.kept }
  try { assert.equal(drop('', true, { done: true }), false); assert.equal(drop('shell', true, { done: true }), true); assert.equal(drop('shell', false, { done: true }), false); assert.equal(drop('shell', true, {}), false); assert.equal(drop('', true, { folded: true }), true) } finally { global.getApp = was }
})
