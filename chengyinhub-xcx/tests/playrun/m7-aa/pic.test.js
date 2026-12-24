'use strict'
// L2-110：正文刚滑停、字还在显，点图第一下就开；Skyline 上图也从原位长大
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path')
const { open, X, sleep } = require('./kit.js'), R = require(path.join(X, 'pages/playrun/story/reading.js'))
const TAP = { target: { dataset: { hero: 'https://x.test/a.jpg', cap: '灯' } }, detail: { y: 300 } }
async function page(t, dice) { const w = await open({ topic: dice ? 1 : 9, dice }); t.after(() => w.close()); await w.enter(); w.page.data.lookOn = true; w.page._tapSettledAt = Date.now(); w.page._revealAt = Date.now(); return w.page }

test('刚滑停就点图：第一下就开；点空白照旧只把字落定', async (t) => {
  const p = await page(t, true), was = global.wx.createSelectorQuery; global.wx.createSelectorQuery = null; t.after(() => { global.wx.createSelectorQuery = was })
  p.onStoryTap({ target: { dataset: {} }, detail: { y: 300 } }); assert.equal((p.data.heroBox || {}).show, false); assert.equal(p._tapSettledAt, 0)
  p._tapSettledAt = Date.now(); p.onStoryTap(TAP); assert.equal(p.data.heroBox.show, true); assert.equal(p.data.heroBox.cap, '灯')
})

test('没开掷骰：这一下照旧只落定', async (t) => {
  const p = await page(t, false); p.onStoryTap(TAP); assert.equal((p.data.heroBox || {}).show, false); assert.equal(p._heroGrow, undefined)
})

/** 假的 Skyline：记下绑的样式和两根弹簧 */
function sky(t, o) {
  const log = { styles: [], springs: [], freed: 0 }, was = global.wx, p = Object.assign({ renderer: 'skyline', data: { reducedMotion: !!(o && o.reduced), heroBox: { show: true, on: false } }, setData(d) { p.data.heroBox.on = d['heroBox.on'] },
    applyAnimatedStyle(sel, f, opt, cb) { log.styles.push([sel, f]); if (!o || !o.stuck) cb({ styleId: 7 }) }, clearAnimatedStyle(sel, ids) { log.freed += ids.length } }, R)
  const q = { select: () => q, boundingClientRect: () => q, exec: (f) => f([o && o.blind ? null : { left: 18, top: 178, width: 354, height: 472 }]) }
  global.wx = Object.assign({}, was, { createSelectorQuery: () => q, worklet: { shared: (v) => ({ value: v }), spring: (to, c) => { log.springs.push(c); return to } } }); t.after(() => { global.wx = was }); return { p, log }
}
const FROM = { left: 30, top: 400, width: 330, height: 440 }

test('Skyline：从原来那张的位置和大小开始，弹簧和网页同一组数，停稳放开绑定', async (t) => {
  const { p, log } = sky(t), shared = []; const make = global.wx.worklet.shared; global.wx.worklet.shared = (v) => { const s = make(v); shared.push(s); return s }
  assert.equal(p._heroGrow(FROM), true); assert.equal(p.data.heroBox.on, true); assert.deepEqual(log.springs.map((c) => [c.stiffness, c.damping]), [[230, 20], [179.4, 17.6]])
  const at = () => log.styles[0][1]().transform.match(/-?[\d.]+/g).map(Number); assert.deepEqual(at(), [0, 0, 1], '停下时不在原位')
  shared.forEach((s) => { s.value = 0 }); const [x, y, s] = at(); assert.deepEqual([x, y].map(Math.round), [0, 206]); assert.ok(Math.abs(s - 330 / 354) < 1e-6)
  await sleep(200); assert.equal(log.freed, 1)
})

test('量不到、绑不上、减弱动态：图照样出来，不卡住', async (t) => {
  const a = sky(t, { blind: true }); assert.equal(a.p._heroGrow(FROM), true); assert.equal(a.p.data.heroBox.on, true)
  const b = sky(t, { stuck: true }); assert.equal(b.p._heroGrow(FROM), true); assert.equal(b.p.data.heroBox.on, false); await sleep(60); assert.equal(b.p.data.heroBox.on, true)
  assert.equal(sky(t, { reduced: true }).p._heroGrow(FROM), false); assert.equal(sky(t).p._heroGrow(null), false)
})
