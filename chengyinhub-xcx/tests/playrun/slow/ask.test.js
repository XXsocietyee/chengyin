'use strict'
// 只给真机对照：noask 一问不发，ask5 一共五问，own 只问这一站那几段，空着照旧一问整章
const test = require('node:test'), assert = require('node:assert/strict'), Q = require('../../../pages/playrun/story/quiz.js')
const g = {}; global.getApp = () => ({ globalData: g }); global.wx = { getWindowInfo: () => ({ windowHeight: 800, windowWidth: 407 }) }
const M = (Q.methods || Q)({ passed: () => false, lookOf: () => 'stardust', opts: {}, req: () => Promise.resolve({}) })
const run = (off) => { g.diceOff = off; g.offHit = {}; const log = [], q = () => ({ selectAll(s) { this.s = s; return this }, select(s) { this.s = s; return this }, fields() { return this }, exec(cb) { log.push(this.s) ; if (cb) cb([[]]) } }); let got
  const p = Object.assign({}, M, { data: { chapterFull: true, chapterParas: [{ i: 0 }, { i: 1, kind: 'text', text: '甲' }], dice: {} }, createSelectorQuery: q, _quizOwn: () => ({ lo: 1, hi: 1 }), _quizNow: {} }); p._quizFrom((l) => { got = l }); assert.deepEqual(got, []); return log }
test('开关', () => {
  assert.deepEqual(run(''), ['.chfull__para']); assert.deepEqual(run('noask'), []); assert.equal(g.offHit.noask, 1)
  assert.equal(run('ask5').length, 5); assert.deepEqual(run('own'), ['#chapter-block-1']); assert.equal(g.offHit.own, 1)
})
test('落点那一问', () => {
  const run = (off, sky) => { g.diceOff = off; g.offHit = {}; let n = 0, got; const p = Object.assign({}, M, { data: { sky, chapterFull: true, chapterParas: [{ i: 0 }], dice: { on: true } }, setData() {}, createSelectorQuery: () => ({}), _quizOwn: () => ({ lo: 0, hi: 0 }), _quizRects(l, cb) { n += 1; cb({}, [null]) } }); p._quizAim(false, (v) => { got = v }); return [n, got] }
  assert.deepEqual(run('', true), [1, false]); assert.deepEqual(run('noaim', true), [0, false]); assert.equal(g.offHit.noaim, 1); assert.deepEqual(run('noaim', false), [1, false])
})
