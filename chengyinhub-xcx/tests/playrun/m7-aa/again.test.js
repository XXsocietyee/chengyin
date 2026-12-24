'use strict'
// L2-032：重进从这一章的章首开始，章名再出一次场；没做完的那一站不自己弹，点了才接着做
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path')
const kit = require('../m7-q/kit.js'), { open, sleep, X } = kit
const resume = require(path.join(X, 'pages/play/utils/story-resume.js'))
/** 做完第一站，第二站的题开着就走 */
async function left(t, o) {
  const a = await open(Object.assign({ kinds: ['choice'], dice: true, rolls: [15] }, o)); if (o && o.dice === false) await a.enter(); else await a.opening()
  await a.start(1); await a.give('choice', true); await a.go(); await a.until(() => a.done.has(1) && a.page.data.nodes[0].done, '第一站走完'); await a.at(2); await a.start(2)
  const kept = a.kept(); a.close(); return { user: a.user, done: a.done, store: kept, srv: a.srv }
}
const watch = (w) => { w.landed = []; w.page._landAt = (x) => w.landed.push(x); w.page._landCurrent = () => w.landed.push('章首'); const f = w.page._scheduleChapterEntrance; w.page._scheduleChapterEntrance = function (a, b) { w.page.data.lookOn = true; const was = w.page.data.reducedMotion; w.page.data.reducedMotion = !!w.still; w.page._runChapterEntrance = () => { w.title = (w.title || 0) + 1 }; f.call(this, a, b); w.page.data.reducedMotion = was } }

test('从章首开始，不自己打开题；点那一站才接着做', async (t) => {
  const was = await left(t); const b = await open({ kinds: ['choice'], dice: true, user: was.user, done: was.done, store: was.store }); t.after(() => b.close()); watch(b)
  await b.enter(); await b.until(() => b.scene === 'story' && b.paras().length, '进故事'); await sleep(60)
  assert.deepEqual(b.landed, ['章首']); assert.equal(b.title, 1, '章名没有再出场'); assert.equal(b.kit.kit || null, null, '题自己开了')
  b.read(2); await sleep(200); assert.equal(b.kit.kit || null, null, '滑到那一站又自己开了')
  b.card(2); await b.until(() => b.ph === 'play' || b.kit.quiz === 'on', '点了就开', 6000); assert.equal(b.page._quizNow.nodeId, '9002')
  await b.until(() => b.ph === 'play', '能做'); await b.give('choice', true); await b.go(); await b.until(() => b.done.has(2), '接着做完'); await sleep(170); if (b.page._chapterTrailNext) { b.page.onStoryDone(); await sleep(60) } await b.at(3); b.read(3); await sleep(60); b.page.onStoryTap({}); await b.until(() => b.kit.quiz === 'on', '后面的站照旧自己开', 6000)
})

test('第一次进来不算重进：第一站照旧读到就开', async (t) => {
  const w = await open({ kinds: ['choice'], dice: true, rolls: [15] }); t.after(() => w.close()); await w.opening(); await w.start(1); assert.equal(w.kit.quiz, 'on')
})

test('没开掷骰：照旧直接回到正开着的那道题', async (t) => {
  const was = await left(t, { dice: false }); const b = await open({ kinds: ['choice'], user: was.user, done: was.done, store: was.store }); t.after(() => b.close()); let opened = ''
  b.page.startStoryGame = (e) => { opened = String(e.currentTarget.dataset.nodeid) }; await b.enter(); await sleep(100)
  if (!opened) assert.equal(resume.read(b.page._runSessionScope()).openNodeId, '9002', '本机记着的那一站')
  assert.equal(opened, '9002')
})
