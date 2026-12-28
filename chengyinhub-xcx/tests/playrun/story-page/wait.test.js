'use strict'
// 进了游戏骰子的分包还没到：最多等 20 秒，屏上是主题自己会动的底；到点才问，真取失败、玩家不想等才换按钮版。
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const { open, sleep, fetched, X } = require('./kit.js')
const ms = (n) => new Promise((r) => setTimeout(r, n))   // 页面里的毫秒
const later = (n) => new Promise((r) => setTimeout(r, n)), never = () => new Promise(() => {}), broken = () => Promise.reject(new Error('没下来'))
const D = (w) => w.page.data.dice, plain = (w) => (D(w).plain || []).length > 0
/** 打开一页，记下 _orderUp 叫了几次：进场动画等的就是这一声 */
async function go(t, o) {
  const pack = typeof o.pack === 'function' ? (id) => (/entry/.test(id) ? o.pack() : undefined) : o.pack   // 字体那次不算
  const w = await open(Object.assign({ rolls: [15] }, o, { pack })), up = w.page._orderUp; w.ups = 0
  w.page._orderUp = function () { w.ups += 1; return up.call(this) }
  global.wx.canvasToTempFilePath = (c) => setImmediate(() => c.success({ tempFilePath: 'tmp/底.jpg' })); w.page.data.reducedMotion = !!o.calm; if (o.still) w.page._cityVideoFailed = true   // 循环片放不出来
  t.after(() => w.close()); w.t0 = Date.now(); w.n0 = fetched.filter((f) => /entry/.test(f)).length; await w.enter(); return w
}
const asked = (w) => fetched.filter((f) => /entry/.test(f)).length - w.n0
const opened = (w, why) => w.until(() => w.scene === 'open', why, 9000)

test('取得慢 12 秒：一直停在等的那一屏，来了照样进骰子，不问、不换按钮版', async (t) => {
  let pack; const w = await go(t, { pack: () => pack || (pack = later(12000)), say: () => undefined })
  await ms(11000); assert.deepEqual([D(w).scene, plain(w), w.asks.length, w.ups, w.page.data.order, w.page.data.chapterParas.length], ['boot', false, 0, 0, 'dice', 0])
  await opened(w, '开局'); assert.ok(Date.now() - w.t0 >= 12000); assert.equal(D(w).plain, null); assert.equal(w.asks.length, 0); assert.ok(w.ups > 0, '骰子出来了没说一声，进场动画撤不掉')
})

test('20 秒还没来才问；点再试，接着等，来了进骰子', async (t) => {
  let n = 0, asks = 0; const w = await go(t, { pack: () => (n += 1) === 1 ? never() : later(3000), say: () => { asks = Date.now(); return true } })
  await ms(18500); assert.equal(w.asks.length, 0, '没到 20 秒就问了'); await w.until(() => w.asks.length, '问'); assert.ok(asks - w.t0 >= 20000 && asks - w.t0 < 23000, '问的时刻：' + (asks - w.t0))
  assert.equal(w.asks[0].confirmText, '再试一次'); assert.ok(w.asks[0].cancelText.length <= 4 && w.asks[0].confirmText.length <= 4)
  await opened(w, '再试以后开局'); assert.equal(asked(w), 2); assert.equal(D(w).plain, null); assert.equal(w.asks.length, 1)
})

test('问着的时候骰子来了：那一问自己收掉，直接开局，收掉不算「不等了」', async (t) => {
  let give; const wait = new Promise((r) => { give = r }), w = await go(t, { pack: wait, say: () => undefined }), sel = w.page.selectComponent
  await w.until(() => w.asks.length, '问', 9000); let shut = 0; w.page.selectComponent = (s) => (s === '#cy-modal-host' ? { onCancel() { shut += 1; w.asks[0].success({ confirm: false, cancel: true }) } } : sel(s))
  give(); await opened(w, '开局'); assert.equal(shut, 1); assert.equal(D(w).plain, null)
})

test('点了不等：按钮版；晚到的不抢；离开以后才答的不理', async (t) => {
  let give; const wait = new Promise((r) => { give = r }), w = await go(t, { pack: wait, say: () => false })
  await w.until(() => plain(w), '按钮版', 9000); give(); await sleep(60); assert.equal(w.stage.c, null); assert.ok(plain(w))
  const a = await go(t, { pack: never, say: () => undefined }); await a.until(() => a.asks.length, '问', 9000); a.close(); a.asks[0].success({ confirm: false, cancel: true }); await sleep(20); assert.ok(!plain(a))
})

test('取失败：自己再取一次，取到了进骰子；两次都失败才换按钮版，不问', async (t) => {
  let n = 0; const w = await go(t, { pack: () => (n += 1) === 1 ? broken() : Promise.resolve(), say: () => undefined }); await opened(w, '开局'); assert.equal(asked(w), 2); assert.equal(D(w).plain, null)
  const b = await go(t, { pack: broken, say: () => undefined }); await b.until(() => plain(b), '按钮版'); assert.deepEqual([asked(b), b.asks.length], [2, 0])
})

test('分包第 19 秒才来：还给它留够开局的时间，不当场换按钮版', async (t) => {
  let pack; const w = await go(t, { pack: () => pack || (pack = later(19000)), slow: 3000, say: () => undefined }); await opened(w, '开局'); assert.equal(D(w).plain, null); assert.equal(w.asks.length, 0)
})

test('离开、收掉以后：不再取、不再问', async (t) => {
  const w = await go(t, { pack: broken, say: () => undefined }); w.close(); await ms(2500); assert.equal(asked(w), 1)
  const b = await go(t, { pack: never, say: () => undefined }); b.page._diceOff(); await ms(21000); assert.equal(b.asks.length, 0); assert.equal(D(b).on, false); assert.deepEqual(Object.keys(D(b)).filter((k) => !['on', 'look', 'pal', 'leads', 'cards', 'seat', 'maps', 'mini'].includes(k)), [])
})

test('没开掷骰：一次都不取，屏上也不多一层', async (t) => {
  const n = fetched.length, w = await go(t, { dice: false, topic: 9 }); await ms(3000); assert.equal(fetched.length, n); assert.equal(D(w).on, false); assert.deepEqual(Object.keys(D(w)).filter((k) => !['on', 'look', 'pal', 'leads', 'cards', 'seat', 'maps', 'mini'].includes(k)), [])
})

/* ---------- 等的时候屏上那一层 ---------- */
const LOOKS = { stardust: 'star', paper: '', survival: 'pour', cyber: '' }
for (const [look, dots] of Object.entries(LOOKS)) test(`等的时候屏上是「${look}」自己的底，一直在动；骰子出来就停`, async (t) => {
  let give; const wait = new Promise((r) => { give = r }), w = await go(t, { pack: wait, say: () => undefined, still: true, look: { style: look.toUpperCase(), palette: 'DEFAULT' } }), p = w.page
  await w.until(() => D(w).hold, '底'); const seen = new Set(), img = D(w).hold.img; assert.ok(look === 'cyber' ? /\/city\/city-default-0\.jpg$/.test(img) && !p.data.lookCity : img === 'tmp/底.jpg', img)
  for (let i = 0; i < 14; i += 1) { seen.add(/transform:.*/.exec(D(w).hold.css)[0]); await ms(1000) } assert.equal(seen.size, 2, '没动'); assert.equal(p.data.wfxKind || '', dots)
  give(); await opened(w, '开局'); const css = D(w).hold.css; await ms(7000); assert.equal(D(w).hold.css, css, '骰子出来了还在动')
})
test('减弱动态：有底，不荡；分包很快就到：不画', async (t) => {
  const w = await go(t, { pack: never, say: () => undefined, calm: true, look: { style: 'PAPER', palette: 'DEFAULT' } }); await w.until(() => D(w).hold, '底'); const css = D(w).hold.css; assert.match(css, /opacity:1/); await ms(8000); assert.equal(D(w).hold.css, css)
  const f = await go(t, { look: { style: 'PAPER', palette: 'DEFAULT' } }); await opened(f, '开局'); assert.equal(D(f).hold, undefined)
})
test('那一层：只在开局这一步出，铺满，不接手指', () => {
  const x = fs.readFileSync(path.join(X, 'pages/play/index.wxml'), 'utf8'), c = fs.readFileSync(path.join(X, 'pages/play/index.wxss'), 'utf8')
  assert.match(x, /<view wx:if="\{\{order === 'dice' && dice\.hold\}\}" class="look-city" style="pointer-events:none;[^"]*transition:opacity \.6s,transform 6s/); const d = require('../guard/layers.js').sheet(c)['look-city']; [/position: ?absolute/, /width: ?100%/, /height: ?100%/].forEach((r) => assert.match(d, r))
})

test('分包 9 秒才来（过了原来的 8 秒）：不出「骰子没拿到」，来了进骰子', async (t) => {
  let pack; const w = await go(t, { pack: () => pack || (pack = later(9000)), say: () => undefined })
  await ms(8500); assert.deepEqual([D(w).scene, plain(w), !!D(w).lost], ['boot', false, false])
  await opened(w, '开局'); assert.deepEqual([plain(w), !!D(w).lost, w.asks.length], [false, false, 0])
})
