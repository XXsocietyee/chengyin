'use strict'
// 第 8 条：故事页拿不到画布，总控的几场换到普通页面（playrun/index）里演，演完接回来
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path')
const { open, sleep } = require('../story-page/kit.js'), { component } = require('../story-page/mount.js')
const RUN = path.join(__dirname, '../../../pages/playrun')
let dv, visit, def
/** 每开一页，工具会清掉模块缓存：跟着页面用同一份 */
function fresh() { dv = require(path.join(RUN, 'story/dice-visit.js')); visit = require(path.join(RUN, 'core/visit.js')); const f = require.resolve(path.join(RUN, 'index/index.js')), was = global.Page; delete require.cache[f]; global.Page = (d) => { def = d }; require(f); global.Page = was }

/** 一页「微信模拟器里的 Skyline」；另一页用真的 playrun/index 和真的 run-stage */
async function pair(t, o) {
  const w = await open(Object.assign({ rolls: [15, 19, 18] }, o)), v = { page: null, opened: 0 }; fresh()
  wx.getDeviceInfo = () => ({ platform: 'devtools' }); wx.getAppBaseInfo = () => ({ SDKVersion: '3.0.0' }); Object.defineProperty(w.page, 'renderer', { value: 'skyline' }); w.page._diceFallSky = () => {}
  const leave = () => { const p = v.page; if (!p) return; v.page = null; p.onUnload(); if (p.c) p.c.gone() }
  wx.navigateTo = (q) => {
    if (v.fail) { setImmediate(() => q.fail({})); return }
    assert.equal(q.url, '/pages/playrun/index/index'); v.opened += 1
    const p = v.page = Object.assign(Object.create(def), { data: Object.assign({}, def.data), c: null })
    p.setData = function (d, f) { Object.assign(this.data, d); if (f) setImmediate(() => f.call(this)) }
    p.selectComponent = (s) => { assert.equal(s, '#stage'); if (!p.c) { const c = p.c = component(path.join(RUN, 'components/run-stage/index')); c.setData({ look: p.data.job.look, pal: p.data.job.pal, page: p.data.job.page }); c.on.view = (e) => { w.log.push('there ' + e.detail.scene); p.onView(e) }; c.on.page = (e) => p.onStagePage(e) } return p.c }
    setImmediate(() => p.onLoad())
  }
  wx.navigateBack = () => setImmediate(leave)
  t.after(() => { wx.navigateBack = () => {}; leave(); w.close() })
  // 那一页的组件借 kit 的手来按
  const there = async (part, i = 0) => { await w.until(() => v.page && v.page.c && v.page.c.data.d[part], '那边的 ' + part); const mine = w.stage.c; w.stage.c = v.page.c; try { await w.tap(part, i) } finally { w.stage.c = mine } }
  return { w, v, there, leave }
}
const at = (p) => p.v.page && p.v.page.c && p.v.page.c._s && p.v.page.c._s.scene
async function first(p) {
  const { w, there } = p; await w.enter(); await w.until(() => at(p) === 'open', '那边开局')
  await there('run-duel'); await w.until(() => p.v.page.c._s.run.start, '掷出'); if (!p.v.page.c._s.run.start.final) await there('run-duel', 1); await there('run-duel'); await there('run-open'); await there('run-points'); await w.until(() => p.v.page.c._s.run.stat, '分好'); await there('run-points')
  await w.until(() => !p.v.page && w.scene === 'story', '自己回到故事')
}

test('开局、分点在那边演完自己回来；故事页接着读，路上那一掷再过去一次', async (t) => {
  const p = await pair(t), { w, v } = p; await first(p)
  assert.equal(v.opened, 1, '开局到分点只过去一次'); assert.equal(w.stage.c.data.remote, true); assert.equal(w.page.data.dice.lock, false); await w.until(() => w.page.data.chapterParas.length, '看完路线图铺正文'); assert.ok(w.run.stat)
  assert.deepEqual(Object.keys(w.stage.c.data.d).filter((k) => ['run-duel', 'run-open', 'run-points'].includes(k)), [], '故事页自己不建要画布的')
  let g = 0; while (w.run.canRoll !== 'mid') { assert.ok(g++ < 12); if (at(p) === 'ball') { await p.there('run-ball'); await w.until(() => !v.page && w.scene === 'story', '回来') } else await w.stop() } await sleep(80)
  const n = v.opened; w.page.onDiceAct({ detail: { type: 'open-roll', payload: { kind: 'mid', from: null } } }); await w.until(() => at(p) === 'duel', '那边掷骰'); assert.equal(v.opened, n + 1)
  await p.there('run-duel'); await w.until(() => v.page.c._s.run.mid, '掷出'); if (!v.page.c._s.run.mid.final) await p.there('run-duel', 1); await p.there('run-duel')
  await w.until(() => !v.page && w.scene === 'story', '回故事'); await w.until(() => w.page.data.dice.mid.d.state === 'done', '点数回到正文')
})
test('那边开着时，故事页说的话送到那边；没开着就对自己的说', async (t) => {
  const p = await pair(t); p.w.page.goBackDetail = () => {}; await p.w.enter(); await p.w.until(() => at(p) === 'open', '那边开局')
  const near = [], far = [], a = p.w.stage.c, b = p.v.page.c, ta = a.tell, tb = b.tell; a.tell = function (n) { near.push(n); return ta.apply(a, arguments) }; b.tell = function (n) { far.push(n); return tb.apply(b, arguments) }
  p.w.page._diceTell('stopped'); assert.deepEqual([near, far], [[], ['stopped']]); assert.equal(p.w.page._diceStage.selectComponent('#run-duel'), b.kids['run-duel'], '找题组件也找那边的')
  p.leave(); p.w.page._diceTell('stopped'); assert.ok(near.includes('stopped')); assert.equal(far.length, 1)
})
test('半路按返回：停住不马上又开，离开主题那句照发', async (t) => {
  const p = await pair(t); let out = 0; p.w.page.goBackDetail = () => { out += 1 }; await p.w.enter(); await p.w.until(() => at(p) === 'open', '那边开局')
  p.leave(); await sleep(150); assert.equal(p.v.opened, 1); assert.equal(out, 1); assert.equal(visit.now(), null)
})
test('普通页面打不开：接回来，不卡住', async (t) => {
  const p = await pair(t); p.w.page.goBackDetail = () => {}; p.v.fail = true; await p.w.enter(); await p.w.until(() => p.w.log.includes('page visit'), '要过去'); await sleep(80); assert.equal(visit.now(), null); assert.ok(p.w.stage.c._s, '总控还在')
})
test('故事页收了以后，那边的话和状态都不再接', () => {
  fresh()
  const log = [], real = { setData: () => {}, start: () => log.push('start'), stop: () => log.push('stop'), resume: () => log.push('resume'), tell: () => log.push('tell') }
  const s = dv.join(real, { data: { dice: { look: 'paper', pal: 'blue', pet: 'mian', page: {} } }, onDicePage: () => log.push('hear') }); wx.navigateTo = () => {}
  s.start({ topicId: 1 }); s.open({ scene: 'duel' }); const job = visit.now(); assert.equal(job.look, 'paper'); assert.deepEqual(job.start, { topicId: 1 })
  s.stop(); job.onPage({ type: 'quiet' }); visit.close(null, true); s.open({}); assert.equal(visit.now(), null); assert.deepEqual(log, ['start', 'stop'])
})
test('平时就在故事页：问不出来、问的时候出错，都不换页', async (t) => {
  fresh(); assert.equal(await dv.where({ renderer: 'webview' }), 'here')
  const g = wx.getDeviceInfo; wx.getDeviceInfo = undefined; assert.equal(await dv.where({ renderer: 'skyline' }), 'here'); wx.getDeviceInfo = g
  const w = await open({ rolls: [15] }); t.after(() => w.close()); wx.navigateTo = () => assert.fail('不该换页'); await w.enter(); await w.until(() => w.scene === 'open', '开局'); assert.equal(w.stage.c.data.remote, false); assert.equal(w.page._diceStage, w.stage.c)
})
