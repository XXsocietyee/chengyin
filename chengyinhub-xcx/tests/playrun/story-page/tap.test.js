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

test('按钮版：连点只发一次，按的那一颗晃；断了换成再试一次；离开以后不再写', async (t) => {
  let hold = false, back = null
  const w = await open({ rolls: [15], pack: () => Promise.reject(new Error('没下来')), say: () => false, serve: (r) => { if (hold && r.url.endsWith('/run/start')) { back = r; return true } return false } })
  t.after(() => w.close()); await w.enter()
  await w.until(() => (w.page.data.dice.plain || []).length, '按钮版', 9000)
  const p = w.page, e = { type: 'tap', currentTarget: { dataset: { b: 0, i: 0 } } }
  hold = true
  p.onPlainTap(e); p.onPlainTap(e); p.onPlainTap(e)
  assert.equal(sent(w, '/api/play/check/run/start'), 1)
  assert.equal(p.data.dice.tap, '0-0'); assert.equal(p.data.act.plainNo, 'no')
  await w.until(() => p.data.act.plain === 'wait', '等着的样子')
  back.fail({ errMsg: 'request:fail' })
  await w.until(() => p.data.act.plain === 'again', '再试一次')
  await w.until(() => !p._plain.busy, '能再点')
  p.onPlainTap(e); assert.equal(sent(w, '/api/play/check/run/start'), 2)
  w.close(); const was = JSON.stringify(p.data.act)
  back.success({ code: 200, data: null }); await ms(9000)
  assert.equal(JSON.stringify(p.data.act), was)
})
