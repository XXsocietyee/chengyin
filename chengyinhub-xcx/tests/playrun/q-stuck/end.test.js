'use strict'
// 第 41 条：滑到章底停稳就自己进下一章。没修时：底线一开始在屏幕下面，微信的观察器不回话，组件以为「一打开就停在章底」，滑到底也不走，这几条都等不到第二章。
const test = require('node:test'), assert = require('node:assert/strict')
const { start, sleep } = require('./kit.js')
const chapter = (w) => String(w.page.data.chapter.id), went = (w) => w.log.filter((l) => l === 'way next').length
async function two(t, o) {
  const w = await start(Object.assign({ kinds: ['choice'], cut: true }, o)); t.after(() => w.close()); await w.opening(); w.clear(); w.page.setData({ reducedMotion: !!o.still })
  for (const n of [1, 2]) {
    await w.start(n); w.deaf = n === 2; await w.give('choice', true); await w.until(() => w.shell && w.ph === 'read' && w.shell._m.view().ready, '能点继续', 6000); w.deaf = false   // 先交的那一次没连上，点了「继续」再去到站：慢在那里
    if (n === 2) w.lag = o.lag; w.shell.onNext(); if (n === 1) { await w.until(() => w.done.has(1), '第一站走完'); await sleep(60) }
  }
  return w
}
const slide = async (w, n = 6) => { for (let i = 0; i < n; i += 1) { w.box.swipe(500); await sleep(12) } }

for (const lag of [100, 1000, 3000]) for (const still of [false, true]) test(`回话慢 ${lag} 毫秒${still ? '，减弱动态' : ''}：滑到底停稳就进第二章，只走一章`, async (t) => {
  const w = await two(t, { lag, still }); await slide(w); await w.until(() => w.page.data.dice.way || went(w), '章底出来', 3000); if (!went(w)) await slide(w)
  await w.until(() => chapter(w) === '702', '进第二章', 1500); await sleep(200); assert.equal(chapter(w), '702'); assert.equal(went(w), 1)
})
test('滑到底那一刻收尾还没拿到（hold），拿到以后自己走，不用再滑', async (t) => {
  const w = await two(t, { lag: 100 }); await w.until(() => w.page.data.dice.way, '章底'); const way = w.page._way; w.page._way = function (x) { const r = way.call(this, x); if (r) r.way.hold = true; return r }; w.page._dice.paint()
  await slide(w); await sleep(80); assert.equal(chapter(w), '701', '还没拿到就走了'); w.page._way = way; w.page._dice.paint(); await w.until(() => chapter(w) === '702', '进第二章', 1500)
})
test('停在章底时整章重铺，章底那一块换成了新的：照样自己走', async (t) => {
  const w = await two(t, { lag: 100 }); await w.until(() => w.page.data.dice.way, '章底'); w.page.setData({ 'sheet.show': true }); await slide(w); const keep = w.page.data.dice.way, old = w.side.c
  w.page.setData({ 'dice.way': null }); w.page.setData({ 'dice.way': keep }); assert.notEqual(w.side.c, old); w.page.setData({ 'sheet.show': false }); await w.until(() => chapter(w) === '702', '进第二章', 1500)
})
test('到底那一下上面还盖着东西：不走，掀开了自己走；掀开前滑走了就不走', async (t) => {
  const w = await two(t, { lag: 100 }); await w.until(() => w.page.data.dice.way, '章底'); w.page.setData({ 'sheet.show': true }); await slide(w); await w.until(() => went(w) === 1, '到底了'); await sleep(60); assert.equal(chapter(w), '701')
  w.box.swipe(-400); w.page.setData({ 'sheet.show': false }); await sleep(100); assert.equal(chapter(w), '701', '滑走了还走'); await slide(w); await w.until(() => chapter(w) === '702', '进第二章', 1500)
})
