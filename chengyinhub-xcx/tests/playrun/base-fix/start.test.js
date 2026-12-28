'use strict'
// 点「开始任务」：断网、慢网都不离开原来那一屏，按钮里等，网好了再点能进。真故事页 + 真 advanced-game + 真题壳。时间快十倍。
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const { open, sleep, X } = require('../m7-q/kit.js')
const ms = (n) => new Promise((r) => setTimeout(r, n))   // 页面里的毫秒
const START = '/api/play/advanced/start', ID = 9001, KEY = 'task' + ID
const read = (f) => fs.readFileSync(path.join(X, 'pages/play', f), 'utf8'), W = read('index.wxml'), POP = read('play-stage.wxml')
const val = (e, d) => new Function('d', 'with(d){return (' + e + ')}')(d)
/** 故事被整屏盖住没有：就用 wxml 上那一条 */
const COVER = /\{\{([^{}]*)\? 'is-covered' : ''\}\}/.exec(W)[1], HIDE = /hide-panel="\{\{([^"]*)\}\}"/.exec(W)[1]
const covered = (p) => !!val(COVER, p.data) && !p.data.playKit.quiz   // 新题面开着时那一层自己写了 visibility:visible
/** 玩法自己那张面板（带压暗）在不在 */
const panel = (w) => { const g = w.game.data; return !!(g.show && (!val(HIDE, w.page.data) || g.error || g.unknown)) }
const act = (w) => (w.page.data.act || {})[KEY] || ''

async function go(t, o) {
  const net = { mode: 'ok', starts: 0, held: [] }, w = await open(Object.assign({ dice: true, rolls: [15] }, o))
  t.after(() => w.close()); const send = w.app.sendRequest
  w.app.sendRequest = (r) => {
    if (r.url !== START || net.mode === 'ok') { if (r.url === START) net.starts += 1; return send(r) }
    net.starts += 1
    if (net.mode === 'off') setImmediate(() => r.fail({ errMsg: 'request:fail' })); else if (net.mode === 'no') setImmediate(() => r.successStatusAbnormal({ code: 409, msg: '这一站还没开放' }, 409)); else net.held.push(() => send(r))
  }
  net.mode = 'off'; await w.opening(); await w.at(1); net.starts = 0
  w.page._autoInlined = { [ID]: true }   // 不让它自己打开，只看手指点的
  w.net = net; w.seen = []; const set = w.page.setData; w.page.setData = (p, cb) => { set(p, cb); w.seen.push(covered(w.page) || panel(w)) }
  w.sheet = () => { const n = w.page.data.nodes.find((x) => Number(x.nodeId) === ID); w.page.setData({ 'sheet.node': n, 'sheet.show': true }); w.press() }
  w.press = () => w.page.openKitStart({ type: 'tap', currentTarget: { dataset: { origin: 'sheet' } } })
  return w
}
const never = (w) => assert.ok(!w.seen.includes(true), '有一刻故事被盖住了')

test('站点卡，断网：卡和故事都留着，字换成「再试一次」；网好了再点就进题', async (t) => {
  const w = await go(t), p = w.page; w.sheet(); await sleep(5)
  assert.equal(p.data.sheet.show, true, '一点卡就没了'); await w.until(() => act(w) === 'again', '再试一次')
  await ms(3000); assert.equal(p.data.sheet.show, true); assert.ok(!p.data.advancedPlay.show); never(w)
  w.net.mode = 'ok'; w.press(); await w.until(() => p.data.playKit.kit, '题到了'); assert.equal(p.data.sheet.show, false); assert.equal(act(w), ''); never(w)
  await w.until(() => w.ph === 'play', '题打开', 6000)
})
test('站点卡，慢网：0.6 秒才转圈，连点只发一次，8 秒换字；晚到的照样进，开局只发过一次', async (t) => {
  const w = await go(t), p = w.page; w.net.mode = 'slow'; w.sheet(); await ms(300); assert.equal(act(w), ''); await w.until(() => act(w) === 'wait', '转圈')
  w.press(); w.press(); assert.equal(p.data.act[KEY + 'No'], 'no'); assert.equal(w.net.starts, 1); assert.equal(p.data.sheet.show, true)
  await w.until(() => act(w) === 'again', '8 秒'); w.net.held.forEach((f) => f()); await w.until(() => p.data.playKit.kit, '题到了'); assert.equal(w.net.starts, 1); assert.equal(p.data.sheet.show, false); never(w)
})
test('等的时候关掉站点卡：晚到的不打开', async (t) => {
  const w = await go(t), p = w.page; w.net.mode = 'slow'; w.sheet(); await ms(1000); p.setData({ 'sheet.show': false }); w.net.held.forEach((f) => f()); await ms(1500)
  assert.ok(!p.data.advancedPlay.show); assert.equal(act(w), '')
})
test('服务器说不行：不写「再试一次」，把它的话说出来', async (t) => {
  const w = await go(t), said = []; global.wx.showToast = (o) => said.push(o.title); w.net.mode = 'no'; w.sheet(); await w.until(() => w.net.starts, '发了'); await ms(1500)
  assert.equal(act(w), ''); assert.equal(w.net.starts, 1); assert.equal(w.page.data.sheet.show, true); never(w)
})
test('故事里的「开始」：题直接从正文里长，不出弹窗；断了换「再试一次」，网好了再点能进', async (t) => {
  const w = await go(t), p = w.page; w.card(1); await w.until(() => act(w) === 'again', '再试一次'); assert.equal(p.data.kitStart.show, false); assert.ok(!p.data.advancedPlay.show); never(w)
  w.net.mode = 'ok'; w.card(1); await w.until(() => p.data.playKit.kit, '题到了'); await ms(800); assert.equal(p.data.kitStart.show, false); never(w)
})
test('读到就自己打开的那一站，断网也不盖；网好了点一下能进', async (t) => {
  const w = await go(t), p = w.page; p._autoInlined = {}; p._autoInline(ID); await w.until(() => act(w) === 'again', '再试一次'); never(w)
  w.net.mode = 'ok'; p.startStoryGame({ type: 'tap', currentTarget: { dataset: { nodeid: ID } } }); await w.until(() => p.data.playKit.kit, '题到了'); never(w)
})
test('没开掷骰：和原来一样，一点就打开玩法，不多发、不出等的样子', async (t) => {
  const w = await open({ dice: false }); t.after(() => w.close()); await w.enter(); await w.at(1); const p = w.page, n = p.data.nodes.find((x) => Number(x.nodeId) === ID); p._autoInlined = { [ID]: true }
  p.setData({ 'sheet.node': n, 'sheet.show': true }); p.openKitStart({ currentTarget: { dataset: { origin: 'sheet' } } })
  await w.until(() => p.data.advancedPlay.show, '题打开（动作第一次点时才取）', 3000); assert.equal(p.data.sheet.show, false); assert.equal(p.data.act, undefined); assert.equal(p.data.dice.on, false); assert.deepEqual(Object.keys(p.data.dice).filter((k) => !['on', 'look', 'pal', 'leads', 'cards', 'seat', 'maps', 'mini'].includes(k)), [])
  await w.until(() => w.ph === 'play', '题打开', 6000)   // 等它开完再关，不然题壳挂在关掉以后，测试进程退不出去
})
test('两颗按钮：掷骰的用 cy-btn，认 act、nudge；没开掷骰的还是原来那颗', () => {
  const two = (s, tap) => [...s.matchAll(new RegExp('<(cy-btn|view)([^>]*bindtap="' + tap + '"[^>]*)>(开始任务|开始)<', 'g'))]
  for (const [s, tap] of [[W, 'openKitStart'], [POP, 'confirmKitStart']]) { const l = two(s, tap); assert.deepEqual(l.map((m) => m[1]), ['cy-btn', 'view']); assert.match(l[0][2], /wx:if="\{\{dice\.on\}\}"/); assert.match(l[0][2], / act="\{\{act\['task'/); assert.match(l[0][2], / nudge="/); assert.match(l[1][2], /wx:else/) }
})
