'use strict'
// 真机对照 diceOff=flat：连线、选字走普通画布，一支显卡画笔都不要，照样能开；空着照旧要一支
const test = require('node:test'), assert = require('node:assert/strict')
const { phone } = require('../feel/phone.js')
async function run(name, off) {
  const g = { diceOff: off }, was = global.getApp; global.getApp = () => ({ globalData: g }); const P = phone(16); let gl = 0
  const add = P.live.add.bind(P.live); P.live.add = (c) => { if (!c.seen) { c.seen = 1; const get = c.getContext; c.getContext = function (t, a) { if (t === 'webgl') gl += 1; return get.call(c, t, a) } } return add(c) }
  try { P.open(name, null, 'stardust', {}); for (let i = 0; i < 80 && !P.s.data.kind; i += 1) await P.go(50); await P.go(4000); const k = P.kid().data; return { gl, on: name === 'match' ? k.gl : k.webgl, kind: P.s.data.kind, hit: (g.offHit || {}).flat || 0, live: [...P.live].some((c) => c.tag !== '离屏' && !/rp__/.test(c.tag)) } } finally { P.free(); global.getApp = was }
}
for (const name of ['match', 'spell']) test(`${name}：写了 flat 不要显卡画布，空着照旧`, async () => {
  assert.deepEqual(await run(name, 'flat'), { gl: 0, on: false, kind: name, hit: 1, live: true })
  assert.deepEqual(await run(name, ''), { gl: 1, on: true, kind: name, hit: 0, live: true })
})
