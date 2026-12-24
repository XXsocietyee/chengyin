'use strict'
// 红米真机 1224：手机自己不觉得断网，只有开题那一下的请求被掐断。按钮要写「再试一次」，不留半开的题；网好了再点就进。
const test = require('node:test'), assert = require('node:assert/strict')
const { start, sleep } = require('../story-gate/kit.js')
const LOOKS = ['stardust', 'paper', 'survival', 'cyber']
const cut = (w) => { const was = w.app.sendRequest; w.cut = true; w.tried = 0; w.app.sendRequest = (r) => { if (w.cut && /advanced\/start/.test(r.url)) { w.tried += 1; setImmediate(() => r.fail({ errMsg: 'request:fail' })); return } was(r) } }
LOOKS.forEach((k) => test(k + '：开题的请求断了，写再试一次，再点就进', async (t) => {
  const w = await start(t, { look: { style: k.toUpperCase(), palette: 'DEFAULT' }, lookClass: 'look--' + k + ' look-dice', at: 'lat' }), p = w.page
  cut(w); assert.equal(p.goStop(9001), true)
  await w.until(() => (p.data.dice.going || {}).state === 'late', '再试一次', 9000).catch((e) => { throw new Error(e.message + ' ' + JSON.stringify({ tried: w.tried, going: p.data.dice.going, a: { show: p.data.advancedPlay.show, err: p.data.advancedPlay.err, inline: p.data.advancedPlay.inline }, up: w.up(), toasts: w.toasts })) })
  await sleep(200); assert.equal(p.data.dice.going.state, 'late', '一会儿又没了'); assert.equal(p.data.advancedPlay.show, false, '半开的题还挂着'); assert.deepEqual(w.up(), { seat: true, go: false, next: false, old: false })
  assert.equal(p.data.chapterParas.filter((x) => x.seat).length, 0, '补的那一行还在')
  w.cut = false; assert.equal(p.goStop(9001), true); await w.until(w.can, '题'); await w.until(() => !p.data.dice.going, '收掉')
}))
