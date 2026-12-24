'use strict'
// L2-109：章首第一段按主题出字；纸本一段写完再写下一段
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path')
const kit = require('./kit.js'), { opening, sleep, X } = kit, R = require(path.join(X, 'pages/playrun/story/reading.js'))
const LOOKS = { STARDUST: 'gather', PAPER: 'type', SURVIVAL: 'mist', CYBER: 'type' }
/** 量位置：每段一个地方，都在屏上 */
const eyes = (w) => { const L = () => w.page.data.chapterParas; w.page.createSelectorQuery = global.wx.createSelectorQuery = () => { const r = []; let s = ''; const q = { in: () => q, select: (x) => { s = x; return q }, selectAll: (x) => { s = x; return q }, fields: () => { r.push(null); return q }, scrollOffset: () => q, boundingClientRect: () => { r.push(s === '.st-scroll' ? { top: 0, bottom: 844, height: 844 } : s === '.st-line' ? L().map((_, i) => ({ top: 150 + i * 60, bottom: 200 + i * 60, height: 50 })) : null); return q }, exec: (f) => setImmediate(() => f && f(r)) }; return q } }
async function page(t, style, o) { const w = await kit.open(Object.assign({ look: { style, palette: 'DEFAULT' } }, o)); t.after(() => w.close()); eyes(w); w.page.showChapterGate = () => {}; w.first = []; const lay = w.page.openChapterFull; w.page.openChapterFull = function () { this.data.lookOn = true; this._look = this._look || { style }; const r = lay.call(this), p = this.data.chapterParas.find((x) => x.routeAfter); if (p) w.first.push({ in: p.in, fx: p.fx, n: (p.chars || []).length }); return r }; return w }

for (const style of Object.keys(LOOKS)) test(style + '：章首第一段先空着再按主题出，出完是整段', async (t) => {
  const w = await page(t, style); w.page._look = { style }; await opening(w); await w.until(() => w.first.length, '铺了'); assert.deepEqual(w.first[0], { in: false, fx: LOOKS[style], n: w.first[0].n }); assert.ok(w.first[0].n > 3)
  await w.until(() => w.page.data.chapterParas.find((p) => p.routeAfter).in, '开始出字')
})

test('减弱动态：直接是写好的；没开掷骰：和原来一样', async (t) => {
  const a = await page(t, 'PAPER', { reduced: true }); a.page._look = { style: 'PAPER' }; await opening(a); await a.until(() => a.first.length, '铺了'); assert.equal(a.first[0].in, true)
  const b = await page(t, 'PAPER', { topic: 9, dice: false }); b.page._look = { style: 'PAPER' }; await b.enter(); await b.until(() => b.first.length, '铺了'); assert.equal(b.first[0].in, true); assert.equal(b.page._penBusy, undefined)
})

test('量不到位置，过一会儿也出来，不空着', async (t) => {
  const w = await page(t, 'STARDUST'); w.page._look = { style: 'STARDUST' }; w.page._settleStory = () => {}; w.page._scheduleChapterEntrance = () => {}; await opening(w); await w.until(() => w.first.length, '铺了'); assert.equal(w.first[0].in, false); await w.until(() => w.page.data.chapterParas.find((p) => p.routeAfter).in, '兜底')
})

test('等章名出来才开始：封面盖着、章名还没出时都空着', async (t) => {
  const w = await page(t, 'PAPER'); w.page._look = { style: 'PAPER' }; const p = w.page, first = () => p.data.chapterParas.find((x) => x.routeAfter); p._scheduleChapterEntrance = () => { p._chEnterPending = true }; await opening(w); await w.until(first, '铺了'); await sleep(120); assert.equal(first().in, false)
  p._chEnterPending = false; p.data.chEnter = 'hold'; await sleep(80); assert.equal(first().in, false); p._settleStory(); await sleep(10); assert.equal(first().in, false, '量到了就抢着写'); p.data.chEnter = 'on'; await sleep(140); assert.equal(first().in, true)
})

/** 只有显字这一半的假页 */
function pen(n, look) {
  const box = { top: 0, bottom: 844 }, p = Object.assign({ data: { dice: { on: true, look: look || 'paper' }, readSkip: false, reducedMotion: false, L: Array.from({ length: n }, () => ({ kind: 'text', fx: 'type', in: false, chars: [{ i: 0, w: 30 }, { i: 20, w: 40 }] })) }, wrote: [], rects: Array.from({ length: n }, (_, i) => ({ top: 100 + i * 80, bottom: 160 + i * 80 })), t0: Date.now() }, R)
  p._settleStory = () => p.data.L.forEach((ln, i) => { if (!ln.in && !p._penBusy(ln, i, p.rects, box)) { ln.in = true; p.wrote.push([i, Date.now() - p.t0]) } }); return p
}
test('纸本：一次只写一段，上一段写完才写下一段', async () => {
  const p = pen(4), one = 20 * 46 + 40; p._settleStory(); assert.deepEqual(p.wrote.map((w) => w[0]), [0]); p._settleStory(); assert.equal(p.wrote.length, 1, '又量一次就写了第二段')
  await sleep(520); assert.deepEqual(p.wrote.map((w) => w[0]), [0, 1, 2, 3]); p.wrote.slice(1).forEach((w, i) => assert.ok(w[1] - p.wrote[i][1] >= one, '第 ' + w[0] + ' 段提前写了'))
})
test('点一下，等着的都出来；正写的那段滑出去了就不等它；别的主题不排队', async () => {
  const p = pen(4); p._settleStory(); p.data.readSkip = true; p._penSkip(); assert.equal(p.wrote.length, 4); assert.equal(p._penT, 0)
  const q = pen(3); q._settleStory(); q.rects[0] = { top: -200, bottom: -100 }; q._settleStory(); assert.deepEqual(q.wrote.map((w) => w[0]), [0, 1])
  const s = pen(4, 'stardust'); s._settleStory(); assert.equal(s.wrote.length, 4)
})
