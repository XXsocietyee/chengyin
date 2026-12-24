'use strict'
// 第 101 条：没开掷骰的线，做完一站点「继续」，等到站的那一会儿，刚做完那一站的老站卡（「开始任务」）一帧不出，直接回故事。
// 到站没成的（太远、要申诉、断网、没定位）：站点卡、弹窗照旧出来，再点能到。没修时：老站卡在请求发出去以前就先打开了。
const test = require('node:test'), assert = require('node:assert/strict')
const { start, sleep } = require('../q-stuck/kit.js')
const VM = [0, 5, 8, 9, 10]
/** 走到第一站答对。o.map：故事页收着，从地图上那张站点卡进来。vm 5 的站不在正文里长题卡，故事页开着也是从站点卡进 */
async function ready(t, vm, o) {
  o = o || {}
  const w = await start({ dice: false, topic: 9, kinds: [o.kind || 'choice'], cut: true, present: o.present, body: (d) => { d.nodes.forEach((n) => { n.validationMethod = vm; if (o.placed) Object.assign(n, { lat: 31.2, lng: 121.4 }) }) } }); t.after(() => w.close())
  await w.enter(); w.page.loadData(); await sleep(40); w.clear(); if (o.placed) w.page._runStartedFact = true
  if (o.map || vm === 5) { w.page.setData({ chapterFull: !o.map, 'sheet.node': w.page.data.nodes[0], 'sheet.show': true }); w.page.startGame() } else await w.start(1)
  if (o.old) return w
  await w.until(() => w.ph === 'play', '题打开', 6000); await w.give('choice', true); await w.until(() => w.shell && w.ph === 'read' && w.shell._m.view().ready, '能点继续', 6000)
  return w
}
/** 每一次 setData 之后都看一眼 */
function watch(w) { const l = [], set = w.page.setData; w.page.setData = (p, cb) => { set(p, cb); l.push(w.page.data.sheet.show) }; return l }
/** 到站请求换一个回法 */
function answer(w, f) { const send = w.app.sendRequest; w.app.sendRequest = (r) => { if (r.url !== '/api/play/arrive') return send(r); w.log.push('POST ' + r.url); setTimeout(() => f(r), w.lag); return undefined }; return () => { w.app.sendRequest = send } }
const card = (w) => w.page.data.sheet.show && String(w.page.data.sheet.node.nodeId) === '9001'

for (const vm of VM) for (const map of [false, true]) for (const lag of [0, 4000]) test(`vm ${vm}，故事页${map ? '没开着' : '开着'}，到站慢 ${lag} 毫秒：老站卡一帧不出`, async (t) => {
  const w = await ready(t, vm, { map }), seen = watch(w); w.lag = lag; w.shell.onNext(); await w.until(() => w.done.has(1) && w.page.data.nodes[0].done, '到站', 6000); if (!map && vm !== 5) await w.at(2); await sleep(200)
  assert.ok(seen.length > 2); assert.ok(!seen.includes(true), '老站卡出来过'); assert.equal(w.log.filter((l) => l === 'POST /api/play/arrive').length, 1)
  if (!map) assert.ok(w.page.data.chapterFull && (vm === 5 || w.paras().some((p) => p.kind === 'game' && String(p.nodeId) === '9002')), '没回到故事接着走')
})
for (const vm of VM) for (const map of [false, true]) test(`vm ${vm}，故事页${map ? '没开着' : '开着'}，太远被拦：站点卡出来，再点能到`, async (t) => {
  const w = await ready(t, vm, { map }), undo = answer(w, (r) => r.success({ code: 500, msg: '还没到这一站附近', intentTerminal: true })); w.lag = 300; w.shell.onNext()
  await w.until(() => card(w), '站点卡', 3000); assert.equal(w.done.size, 0); undo(); w.lag = 0; w.page.onSheetGoTap(); await w.until(() => w.page.data.nodes[0].done, '再点到了', 3000); assert.equal(w.page.data.sheet.show, false)
})
test('要申诉的：站点卡带着「申诉」出来', async (t) => {
  const w = await ready(t, 5); answer(w, (r) => r.success({ code: 500, msg: '移动过快', errorCode: 'ROUTE_GUARD_REJECTED', intentTerminal: true, data: { appealable: true, appealBizType: 'play_arrive_guard', auditId: 7 } })); w.shell.onNext(); await w.until(() => card(w), '站点卡', 3000)
})
test('断网、请求没送到：站点卡出来，网好了再点能到', async (t) => {
  const w = await ready(t, 5); const undo = answer(w, (r) => r.fail({ errMsg: 'request:fail' })); w.shell.onNext(); await w.until(() => card(w), '站点卡', 3000); undo(); await sleep(50)
  w.page.onSheetGoTap(); await sleep(100); if (!w.page.data.nodes[0].done) w.page.verifyArrivalWrite(); await w.until(() => w.page.data.nodes[0].done, '再点到了', 4000)
})
test('没定位、弹窗问着，请求没发出去：站点卡也出来，不卡在半路', async (t) => {
  const w = await ready(t, 5); let asked = 0; w.page.onArriveTap = () => { asked += 1 }; w.shell.onNext(); await w.until(() => card(w), '站点卡', 3000); assert.equal(asked, 1)
})
test('正在重取定位：老站卡等着，取到就直接到', async (t) => {
  const w = await ready(t, 5), seen = watch(w), go = w.page.onArriveTap; let fix = null; w.page.data.gpsOk = true; global.wx.getLocation = (o) => { fix = o }
  w.page.onArriveTap = function () { this._loc = null; this._freshStartFix(() => go.call(this)) }; w.shell.onNext(); await w.until(() => fix, '取定位'); await sleep(400); assert.ok(!seen.includes(true), '等定位的时候老站卡出来了')
  fix.success({ latitude: 31.2, longitude: 121.4, accuracy: 10 }); await w.until(() => w.page.data.nodes[0].done, '到站', 3000); assert.ok(!seen.includes(true))
})
test('等的时候离开了页面：不再放老站卡', async (t) => {
  const w = await ready(t, 5); w.page.onArriveTap = () => {}; w.shell.onNext(); await w.until(() => w.page._cardOf, '等着'); w.page._quizFree(); await sleep(200); assert.equal(w.page.data.sheet.show, false)
})
test('商家日：进店回执只算到了、还没做完，页面自己去店里，不把老站卡放出来', async (t) => {
  const w = await ready(t, 5), went = []; global.wx.navigateTo = (o) => went.push(o.url); w.page.setData({ mode: 2 }); const seen = watch(w)
  answer(w, (r) => r.success({ code: 200, intentTerminal: true, data: { arrived: true } })); w.shell.onNext(); await w.until(() => went.length, '去店里', 3000); await sleep(300); assert.ok(!seen.includes(true))
})
