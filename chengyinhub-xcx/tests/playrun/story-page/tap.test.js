'use strict'
// 真的故事页：连点到站、连点按钮版的按钮，都只发一次，按钮晃一下；离开以后晚回来的不再动它。时间快十倍。
const test = require('node:test'), assert = require('node:assert/strict')
const { open, sleep, H } = require('./kit.js')
const ms = (n) => new Promise((r) => setTimeout(r, n))   // 页面里的毫秒
const sent = (w, u) => w.log.filter((l) => l === 'POST ' + u).length

test('到站：连点只发一次，等着、晃一下；回来以后按钮回到平时', async (t) => {
  let back = null
  const w = await open({ rolls: [15], serve: (r) => { if (r.url === '/api/play/arrive') { back = r; return true } return false } })
  t.after(() => w.close()); await w.enter(); await w.until(() => w.scene === 'open', '开局')
  const p = w.page; p.arrive = H.loadPageConfig().arrive; p._isRouteWriteContextCurrent = () => true; p._routeWritePayload = (k, id, x) => Object.assign({ routeSessionId: 's1' }, x)   // 帮手把到站换成了记一笔，这里要真的；路线版本不在这里测
  p.arrive(9001, 'arrive'); p.arrive(9001, 'arrive'); p.arrive(9001, 'arrive')
  assert.equal(p.data.act.arriveNo, 'no')
  await w.until(() => back, '到站发出去')
  await w.until(() => p.data.act.arrive === 'wait', '等着的样子')
  p.arrive(9001, 'arrive'); await sleep(5)
  assert.equal(sent(w, '/api/play/arrive'), 1)
  back.success({ code: 500, intentTerminal: true, msg: '还没到这一站附近' })
  await w.until(() => !p.data.act.arrive, '按钮回到平时')
})

test('按钮版：连点只发一次，按的那一颗晃；断了照旧等着、到点原样补发；满 35 秒才换成再试一次；离开以后不再写', async (t) => {
  let hold = false, back = null; const URL = '/api/play/check/run/start', got = [], kept = (r) => JSON.stringify([r.method, r.url, r.data, r.header])
  const w = await open({ rolls: [15], pack: () => Promise.reject(new Error('没下来')), say: () => false, serve: (r) => { if (hold && r.url === URL) { back = r; got.push(kept(r)); return true } return false } })
  t.after(() => w.close()); await w.enter()
  await w.until(() => (w.page.data.dice.plain || []).length, '按钮版', 9000)
  const p = w.page, e = { type: 'tap', currentTarget: { dataset: { b: 0, i: 0 } } }, looks = [], set = p.setData
  p.setData = (d, cb) => { if ('act.plain' in d) looks.push([Date.now() - t0, d['act.plain']]); set.call(p, d, cb) }
  hold = true; const t0 = Date.now()
  p.onPlainTap(e); p.onPlainTap(e); p.onPlainTap(e)
  assert.equal(sent(w, URL), 1)
  assert.equal(p.data.dice.tap, '0-0'); assert.equal(p.data.act.plainNo, 'no')
  await w.until(() => p.data.act.plain === 'wait', '等着的样子')
  await w.until(() => !p.data.act.plainNo, '晃完')
  // 断了：还是等着；再点只晃一下，不多发
  back.fail({ errMsg: 'request:fail' }); await sleep(20)
  assert.equal(p.data.act.plain, 'wait'); p.onPlainTap(e); assert.equal(p.data.act.plainNo, 'no'); assert.equal(sent(w, URL), 1)
  // 一直不好：隔一会儿重读，确实没掷就补发，每一次都和头一次一字不差
  while (Date.now() - t0 < 33500) { if (back) { const b = back; back = null; setImmediate(() => b.fail({ errMsg: 'request:fail' })) } await sleep(5); if (Date.now() - t0 < 34500) assert.equal(p.data.act.plain, 'wait', `${Date.now() - t0} 毫秒就不等了`) }
  assert.ok(got.length >= 3, '没有补发：' + got.length); got.forEach((q) => assert.equal(q, got[0], '补发的和头一次不一样'))
  await w.until(() => p.data.act.plain === 'again', '再试一次', 6000)
  assert.deepEqual(looks.map((x) => x[1]), ['wait', 'again']); assert.ok(looks[1][0] >= 34900, '提前放弃：' + looks[1][0])
  await w.until(() => !p._plain.busy, '能再点')
  const n = sent(w, URL); back = null; p.onPlainTap(e); assert.equal(sent(w, URL), n + 1); await w.until(() => back, '发出去')
  w.close(); const was = JSON.stringify(p.data.act)
  back.success({ code: 200, data: null }); await ms(9000)
  assert.equal(JSON.stringify(p.data.act), was)
})
