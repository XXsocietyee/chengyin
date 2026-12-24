'use strict'
// 第 6 条：纪念卡上直接点「再走一条线」，通关面板没打开过也要能开新的一局
const test = require('node:test'), assert = require('node:assert/strict')
const { open, sleep } = require('../story-page/kit.js')

const OLD = { topicId: 1, sessionId: 's1', playInstanceId: 'default', status: 'COMPLETED', replayAllowed: true }
const NEW = { topicId: 1, sessionId: 's2', playInstanceId: 'replay:s1', status: 'ACTIVE' }
/** 开一页，把现有重玩接口换成假的；state(id) 决定那一局现在的样子 */
async function page(t, o = {}) {
  const asked = [], went = []; let made = false
  const w = await open({ rolls: [15], serve: (r) => {
    if (r.url === '/api/play/theme/state') { asked.push('state ' + (r.data.sessionId || '')); r.success({ code: 200, data: r.data.sessionId === 's1' ? Object.assign({}, OLD, o.old) : made ? NEW : Object.assign({}, OLD, o.old) }); return true }
    if (r.url === '/api/play/theme/replay') { asked.push('replay ' + r.data.sessionId); if (o.net && o.net()) { r.fail({ errMsg: 'request:fail' }); return true } made = true; r.success({ code: 200, data: NEW }); return true }
    if (r.url === '/api/play/run-session/clear') { r.success({ code: 200 }); return true }
    return false
  } })
  t.after(() => w.close()); wx.redirectTo = (q) => went.push(q.url)
  await w.enter(); await w.until(() => w.scene === 'open', '开局')
  w.page._playOwner = w.page._playMember()   // 登录过的人
  w.run.sessionId = 's1'; w.page.onDiceRun({ detail: { run: w.run } })
  return { w, asked, went, tap: () => w.stage.c.onAct({ detail: { type: 'again' } }) }
}

test('通关面板没打开过：先把局号交过去，服务器准了就开新局', async (t) => {
  const p = await page(t); assert.equal(p.w.page.data.themeRecordsState, null); assert.ok(!(p.w.page.data.themeBag || {}).replayAllowed, '前提：手里没有能重玩的记录')
  p.tap(); await p.w.until(() => p.went.length, '开新局')
  assert.deepEqual(p.asked.slice(0, 2), ['state s1', 'replay s1']); assert.match(p.went[0], /^\/pages\/play\/index\?topicId=1/)
  await sleep(60); assert.equal(p.went.length, 1)
})
test('背包是走到一半读的，里面写着还不能重玩：照样问服务器', async (t) => {
  const p = await page(t); p.w.page.setData({ themeBag: { sessionId: 's1', replayAllowed: false } })
  p.tap(); await p.w.until(() => p.went.length, '开新局'); assert.equal(p.asked.filter((x) => x.startsWith('replay')).length, 1)
})
test('连点几下只开一局', async (t) => {
  const p = await page(t); p.tap(); p.tap(); p.tap(); await p.w.until(() => p.went.length, '开新局'); p.tap(); await sleep(80)
  assert.equal(p.went.length, 1); assert.equal(p.asked.filter((x) => x.startsWith('replay')).length, 1)
})
test('服务器不准：不开，说原因，还能再点', async (t) => {
  const p = await page(t, { old: { replayAllowed: false } }); p.tap(); await p.w.until(() => p.asked.length === 1, '问了'); await sleep(60)
  assert.equal(p.went.length, 0); assert.ok(!p.asked.some((x) => x.startsWith('replay'))); assert.match(p.w.page.data.themeRecordsError, /暂不能再玩/)
  p.tap(); await p.w.until(() => p.asked.length === 2, '再点还会问')
})
test('断网：没开成说一声，网好了再点就行，不多开一局', async (t) => {
  let off = true; const p = await page(t, { net: () => off }); p.tap(); await p.w.until(() => p.w.page.data.themeRecordsError, '说没确认'); assert.equal(p.went.length, 0)
  off = false; await sleep(40); p.tap(); await sleep(80); assert.equal(p.went.length, 0); assert.equal(p.asked.filter((x) => x.startsWith('replay')).length, 1, '结果不明时只读不重发')
})
test('组队局照旧不能自己重开', async (t) => {
  const p = await page(t); p.w.page.setData({ themeBag: { sessionId: 's1', scope: 'TEAM', replayAllowed: true } }); p.tap(); await sleep(60)
  assert.deepEqual(p.asked, []); assert.equal(p.went.length, 0)
})
