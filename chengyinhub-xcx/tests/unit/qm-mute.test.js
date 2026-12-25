'use strict'
const test = require('node:test'), assert = require('node:assert/strict'), wait = (n) => new Promise((ok) => setTimeout(ok, n))
function fresh(off) {
  const g = { diceOff: off }, sent = []; global.getApp = () => ({ globalData: g }); delete require.cache[require.resolve('../../utils/qm.js')]
  const ctx = { slow: 1, createSelectorQuery() { const c = [], q = {}; ['in', 'select', 'selectAll', 'fields', 'boundingClientRect', 'scrollOffset', 'node'].forEach((m) => { q[m] = (...a) => { c.push([m, a]); return q } }); q.exec = (cb) => { sent.push(c[0][1][0]); setTimeout(() => cb && cb(['答' + c[0][1][0]]), ctx.slow) }; ctx.q = q; return q } }
  return { g, sent, ctx, qm: require('../../utils/qm.js') }
}
const R = { rect: true }
test('开关空着：给的就是原来那个，什么都不记', () => { const { qm, ctx, g, sent } = fresh(''); qm.tap(); let n = 0; qm.back(() => { n = 1 }); assert.equal(n, 1, '当场往下走'); assert.equal(qm(ctx), ctx.q); qm(ctx).select('a').fields(R).exec(); assert.deepEqual(sent, ['a']); assert.deepEqual(g, { diceOff: '' }) })
test('扣住：点下去到回话后 0.6 秒一条都不发，画布节点放行；过了按原次序放，都回', async () => {
  const { qm, ctx, g, sent } = fresh('mute'), got = []; qm.tap()
  qm(ctx).select('甲').fields(R).exec((r) => got.push(r[0])); const q = qm(ctx).select('乙').fields({ node: true, rect: true, scrollOffset: true }); q.select('丙').boundingClientRect(); q.exec((r) => got.push(r[0]))
  qm(ctx).select('画布').fields({ node: true, size: true }).exec((r) => got.push(r[0])); assert.deepEqual(sent, ['画布'])
  await wait(30); let on = 0; qm.back(() => { on = 1 }); assert.equal(on, 1); qm(ctx).select('丁').fields({ size: true, computedStyle: ['color'] }).exec((r) => got.push(r[0])); await wait(560); assert.deepEqual(sent, ['画布'], '回话后还扣着')
  await wait(200); assert.deepEqual(got, ['答画布', '答甲', '答乙', '答丁']); const x = g.qm[0]; assert.deepEqual([x.held.length, x.pass.length, x.flying.length], [3, 1, 0]); assert.equal(g.offHit.mute, 3)
  qm(ctx).select('戊').fields(R).exec(); assert.equal(sent.at(-1), '戊', '过了就照常')
})
test('早先发出去的还在路上：记下来；写了 drain 就等它回完再走', async () => {
  for (const [off, held] of [['mute', false], ['mute,drain', true]]) { const { qm, ctx, g } = fresh(off); ctx.slow = 80; qm(ctx).select('早').fields(R).exec(() => {}); qm.tap(); let on = 0; qm.back(() => { on = 1 }); assert.equal(on, held ? 0 : 1); assert.equal(g.qm[0].flying[0][0], '早'); await wait(130); assert.equal(on, 1); assert.equal(g.qm[0].wait > 50, held) }
})
test('问的那个已经拆了：照量不到回，不让人干等，后面的照放', async () => {
  const { qm, ctx, sent } = fresh('mute'), got = [], dead = { createSelectorQuery() { throw new Error('拆了') } }; qm.tap()
  qm(dead).select('a').boundingClientRect((r) => got.push(['单', r])).select('b').fields(R).exec((r) => got.push(r)); qm(ctx).select('c').fields(R).exec((r) => got.push(r)); qm.back(() => {}); await wait(700); assert.deepEqual(got, [['单', null], [null, null], ['答c']]); assert.deepEqual(sent, ['c'])
})
test('放到一半又点了一题：剩下的接着扣，下一次放，不丢', async () => {
  const { qm, ctx, sent } = fresh('mute'); qm.tap(); for (let i = 0; i < 20; i += 1) qm(ctx).select('n' + i).fields(R).exec(); qm.back(() => {}); await wait(700); const n = sent.length; assert.ok(n > 0 && n < 20, String(n)); qm.tap(); await wait(60); assert.ok(sent.length - n <= 1); qm.back(() => {}); await wait(1150); assert.deepEqual(sent, Array.from({ length: 20 }, (_, i) => 'n' + i))
})
