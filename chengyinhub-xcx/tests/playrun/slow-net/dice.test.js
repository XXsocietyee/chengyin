'use strict'
// 开了掷骰的主题，慢网、断网时现有用例没走到的几条路：只要到达的站点「我到了」、开过题退回来再点、一站两题点「继续」。
// 真页面（story-gate/kit.js）。node --test tests/playrun/slow-net/dice.test.js
const test = require('node:test'), assert = require('node:assert/strict')
const { start, sleep, onScreen } = require('../story-gate/kit.js')

const state = (w) => (w.page.data.dice.going || {}).state
/** 这一段里屏上一直是故事或题，没出过站点卡和老面板 */
function watch(w, also = []) {
  const p = w.page, set = p.setData, bad = new Set()
  p.setData = (x, cb) => { set(x, cb); const k = p.data.playKit || {}, s = onScreen(w); if (!['story', 'quiz', ...also].includes(s)) bad.add(s); if (p.data.sheet.show) bad.add('老卡'); if (k.kit && !k.quiz) bad.add('老面板') }
  return () => assert.deepEqual([...bad], [])
}
/** 只挡开局 / 玩法这几个接口 */
function slowly(w, ms) {
  const was = w.app.sendRequest, n = { starts: 0 }
  w.app.sendRequest = (r) => { if (!/advanced\//.test(r.url)) return was(r); if (/advanced\/start/.test(r.url)) n.starts += 1; setTimeout(() => was(r), ms) }
  return n
}

test('只要到达的站，「我到了」断网：写「再试一次」；网好了再点就到，只交一次', async (t) => {
  const w = await start(t, { bare: true, kinds: ['choice'] }), p = w.page, ok = watch(w)
  w.off = true; assert.equal(p.goStop(9001), true); assert.equal(state(w), 'sent', '按下没有马上有样子'); await w.until(() => state(w) === 'late', '再试一次', 3000); assert.equal(w.posts.length, 0)
  w.off = false; assert.equal(p.goStop(9001), true); await w.until(() => w.count() === 1, '到站', 4000); assert.equal(w.posts.length, 1); ok()
})
test('只要到达的站，「我到了」回话慢：一直在等，再点不重交', async (t) => {
  const w = await start(t, { bare: true, kinds: ['choice'] }), p = w.page, ok = watch(w)
  w.lag = 2000; p.goStop(9001); assert.equal(state(w), 'sent'); await w.until(() => state(w) === 'wait', '三个点', 1800); assert.equal(p.goStop(9001), false); p.onArriveTap()
  await w.until(() => w.count() === 1, '到站', 6000); assert.equal(w.posts.length, 1); ok()
})
for (const net of ['断网', '回话慢']) {
  test(`开过题、按返回，再点时${net}：故事留着，按钮里等，不黑`, async (t) => {
    const w = await start(t, { kinds: ['choice'] }), p = w.page
    p.goStop(9001); await w.until(w.can, '题'); await sleep(300); p.onGameStageBack(); await w.until(() => !w.can() && w.up().seat, '回到故事', 6000); await sleep(200)
    const ok = watch(w)
    if (net === '断网') {
      w.off = true; p.goStop(9001); await w.until(() => state(w) === 'late', '再试一次', 3000); assert.equal(p.data.advancedPlay.show, false)
      w.off = false; p.goStop(9001)
    } else {
      const n = slowly(w, 2000); p.goStop(9001); await w.until(() => state(w) === 'wait', '三个点', 1800); assert.equal(p.data.advancedPlay.show, false); p.goStop(9001); await w.until(w.can, '题', 6000); assert.equal(n.starts, 1, '重复开局')
    }
    await w.until(w.can, '题', 6000); ok()
  })
}
test('一站两题：第一道过了点「继续」时服务器一直不回话，照样到第二道，不露老面板，不用再点', async (t) => {
  const w = await start(t, { kinds: [['choice', 'spell']] }), p = w.page
  p.goStop(9001); await w.until(w.can, '第一道'); await w.give('choice', true); await w.until(() => w.ph === 'read', '读回复', 6000)
  w.app.sendRequest = () => {}   // 第二道在第一道的回执里已经给了
  const ok = watch(w, ['none']); await w.go()   // 'none'：收题面那一下有 10–20 毫秒两层都不在，不慢网也一样
  await w.until(() => w.can() && w.shell.data.q.kind === 'spell', '第二道', 6000); ok(); assert.equal(w.posts.length, 0, '两道没答完就交了站')
})
