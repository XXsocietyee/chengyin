'use strict'
// 第 82 条第 4 点：「按桌面完成？」一局只问一次
const test = require('node:test'), assert = require('node:assert/strict'), { start, again, desk, sleep, open } = require('./kit.js')
const pick = async (t, o) => { const a = await start(t, Object.assign({ say: desk }, o)); a.page.onStoryDone(); await a.until(a.can, '题'); assert.deepEqual(a.asked, ['开启定位', '没开定位，按桌面完成？']); return a }
const into = async (b) => { await b.until(() => b.scene === 'story' && b.page.data.order === 'read' && b.paras().length, '进故事', 8000); await sleep(60) }
test('选过、题没答就退出，再进来：不问，到站带着桌面完成', async (t) => {
  const a = await pick(t), b = await again(t, a, { say: desk }); await into(b); b.page.onStoryDone(); await b.until(b.can, '题'); assert.deepEqual(b.asked, []); await b.give('choice', true); await b.go(); await b.until(() => b.count() === 1, '1/8'); assert.equal(b.posts[0].startMode, 'DESK')
})
test('「再想想」不算选过：再进来照样问', async (t) => {
  const a = await start(t, { say: () => false }); a.page.onStoryDone(); await a.until(() => a.asked.length === 2, '问完'); await sleep(40); const b = await again(t, a, { say: desk }); await into(b); b.page.onStoryDone(); await b.until(b.can, '题'); assert.deepEqual(b.asked, ['没开定位，按桌面完成？'])
})
test('换一局：重新问', async (t) => {
  const a = await pick(t), store = a.kept(); a.close(); const key = Object.keys(store).find((k) => k.startsWith('cy_story_resume:') && k.endsWith(':r' + a.rid())); assert.equal(store[key].startChoice.startMode, 'DESK')
  const b = await open({ say: desk, store: { [key]: Object.assign({}, store[key]) } }); t.after(() => b.close()); await b.opening(); await b.ready(1); b.page.onStoryDone(); await b.until(b.can, '题'); assert.ok(b.asked.includes('没开定位，按桌面完成？'), JSON.stringify(b.asked))
})
test('换账号：重新问', async (t) => {
  const a = await pick(t), store = a.kept(); a.close(); const b = await open({ say: desk, store }); t.after(() => b.close()); b.app.getUserID = () => 2; b.page._playOwner = '2'; b.page._playLoginContext = null; await b.opening(); await b.ready(1); b.page.onStoryDone(); await b.until(b.can, '题'); assert.ok(b.asked.includes('没开定位，按桌面完成？'), JSON.stringify(b.asked))
})
test('没退出、页面上直接重新开始一局：上一局选的不算', async (t) => {
  const a = await pick(t), p = a.page; assert.equal(p._deskStart(), true); p._routeState = Object.assign({}, p._routeState, { sessionId: '99' }); p._savedStart(); assert.equal(p._deskStart(), false); assert.equal(p._chosenStartMode(), null)
})
test('服务器已经记了：读它的，本机没有也不问', async (t) => {
  const b = await start(t, { say: desk, body: (d) => { d.runStartMode = 'DESK'; d.runStarted = true } }); assert.equal(b.page._deskStart(), true); b.page.onStoryDone(); await b.until(b.can, '题'); assert.deepEqual(b.asked, [])
})
