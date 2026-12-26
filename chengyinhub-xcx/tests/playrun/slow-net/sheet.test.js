'use strict'
// 慢网、断网点站点卡上的「我已到达」「开始任务」（没开掷骰的主题）：按钮要有项目的等待样子、没成写「再试一次」，只交一次，晚到的回话不盖别的卡。
// node --test tests/playrun/slow-net/sheet.test.js
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const { open, sleep, X } = require('../story-gate/kit.js')
const TAP = { type: 'tap', currentTarget: { dataset: {} } }
const WXML = fs.readFileSync(path.join(X, 'pages/play/index.wxml'), 'utf8')

async function sheet(t, o) {
  const w = await open(Object.assign({ dice: false, kinds: ['choice'], at: 'lat' }, o)), p = w.page
  t.after(() => w.close()); await w.enter(); await w.until(() => w.node(1), '站点读到')
  p.openSheet(w.node(1)); await w.until(() => p.data.sheet.show, '站点卡出来')
  w.act = (k) => (p.data.act || {})[k] || ''
  w.starts = 0; const was = w.app.sendRequest
  w.app.sendRequest = (r) => { if (/advanced\/start/.test(r.url)) { w.starts += 1; if (w.slowStart) { const ms = w.slowStart; return setTimeout(() => was(r), ms) } } return was(r) }
  w.net = (on) => { w.off = !on; p.setData({ netOff: !on }) }
  return w
}

test('我已到达，回话慢：按钮在等，再点不重交，回话到了收掉', async (t) => {
  const w = await sheet(t, { bare: true }), p = w.page
  w.lag = 5000; p.onSheetGoTap(); await sleep(100); assert.equal(w.act('arrive'), 'wait')
  p.onSheetGoTap(); await sleep(50)
  await w.until(() => w.count() === 1, '到站'); await sleep(50); assert.equal(w.act('arrive'), ''); assert.equal(w.posts.length, 1)
})
test('我已到达，断网：写「再试一次」；网好了点一下就成，只算一次', async (t) => {
  const w = await sheet(t, { bare: true }), p = w.page
  w.net(false); p.onSheetGoTap(); await sleep(200); assert.equal(w.act('arrive'), 'again'); assert.equal(p.data.sheet.show, true)
  w.net(true); p.onSheetGoTap(); await w.until(() => w.count() === 1, '到站'); assert.equal(w.posts.length, 1); assert.equal(w.act('arrive'), '')
})
test('我已到达，还没回来就换一张站点卡：新卡的按钮是干净的', async (t) => {
  const w = await sheet(t, { bare: true }), p = w.page
  w.lag = 20000; p.onSheetGoTap(); await sleep(150); assert.equal(w.act('arrive'), 'wait')
  p.closeSheet(); await sleep(100); p.openSheet(w.node(2)); await sleep(100); assert.equal(w.act('arrive'), '')
})
test('开始任务，开局回得慢：站点卡留着，按钮在等，回来才开玩法', async (t) => {
  const w = await sheet(t), p = w.page
  w.slowStart = 11000; p.startGame(TAP); await sleep(150)
  assert.equal(p.data.sheet.show, true, '站点卡收了'); assert.equal(p.data.advancedPlay.show, false, '空面板盖上来了'); assert.equal(w.act('task9001'), 'wait')
  p.startGame(TAP); await sleep(750); assert.equal(w.starts, 1, '重复开局'); assert.equal(w.act('task9001'), 'again', '8 秒没回要能再试')
  await w.until(() => p.data.advancedPlay.show, '回话到了开玩法'); assert.equal(p.data.sheet.show, false)
})
test('开始任务，断网：不黑屏，写「再试一次」；网好了点一下就开', async (t) => {
  const w = await sheet(t), p = w.page
  w.net(false); p.startGame(TAP); await sleep(300)
  assert.equal(p.data.sheet.show, true); assert.equal(p.data.advancedPlay.show, false); assert.equal(w.act('task9001'), 'again')
  w.net(true); p.startGame(TAP); await w.until(() => p.data.advancedPlay.show, '开玩法', 4000)
})
test('开始任务，等着时关了卡：晚到的回话不开玩法', async (t) => {
  const w = await sheet(t), p = w.page
  w.slowStart = 5000; p.startGame(TAP); await sleep(150); p.closeSheet(); await sleep(900); assert.equal(p.data.advancedPlay.show, false)
})
test('程序自己开的（背包开始任务以后接着开站）：照旧直接开，不等在卡上', async (t) => {
  const w = await sheet(t), p = w.page
  p.startGame(); await sleep(100); assert.equal(p.data.advancedPlay.show, true); assert.equal(w.act('task9001'), '')
  await w.until(() => !w.game.data.loading, '开局读完')
})
test('圣诞颂歌照旧：按钮不接等待样子', async (t) => {
  const w = await sheet(t, { bare: true }), p = w.page
  p.setData({ carol: true }); w.lag = 3000; p.onSheetGoTap(); await sleep(100); assert.equal(w.act('arrive'), '')
})
test('站点卡上的几颗按钮都接着等待样子', () => {
  const tags = WXML.match(/<cy-btn[^>]*bindtap="(startGame|openKitStart)"[^>]*>/g)
  assert.equal(tags.length, 2); tags.forEach((x) => assert.match(x, /act="\{\{act\['task' \+ sheet\.node\.nodeId\] \|\| ''\}\}"/, x))
  assert.match(WXML, /<cy-btn wx:if="\{\{dice\.on \|\| act\['task' \+ sheet\.node\.nodeId\]\}\}" class="lk-go"/)
})
