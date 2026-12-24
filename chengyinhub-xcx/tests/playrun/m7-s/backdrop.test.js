'use strict'
// 故事页后面那一层：开了掷骰的主题真的赋了值，普通主题一处不变，画布用完就放。
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const X = path.join(__dirname, '../../..'), { createBackdrop } = require(path.join(X, 'pages/playrun/story/backdrop.js'))
const { open, sleep } = require('../story-page/kit.js')
const tick = () => new Promise((r) => setImmediate(() => setTimeout(r, 5)))

function rig(o = {}) {
  const log = { made: [], freed: 0, weather: [], exports: [], bind: 0 }
  global.wx = Object.assign({}, global.wx, {
    getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844 }),
    createOffscreenCanvas: (s) => { const c = { width: s.width, height: s.height, getContext: () => ({}) }; log.made.push(c); return c },
    canvasToTempFilePath: (a) => { log.exports.push(a); if (!o.hold) (o.fail ? a.fail() : a.success({ tempFilePath: 'wxfile://tmp/' + log.exports.length + '.jpg' })) },
  })
  const world = { handles: () => o.handles !== false, create: (l, W, H, q) => { log.weather.push(q.weather); return {} }, backdrop: () => (o.xmas ? false : undefined), draw: (w, c, n, reduced) => { log.reduced = reduced }, free: () => { log.freed += 1 } }
  const page = { data: { worldBg: '' }, _look: Object.assign({ style: 'SURVIVAL', palette: 'WHITE' /* 还没有场景图的故事底，走自己画的那条路 */, dice: true }, o.look), _lookKey: 'k', wx: '', _chapterWeather() { return this.wx }, _skyBind() { log.bind += 1 }, setData(p, cb) { log.set = (log.set || 0) + 1; Object.assign(this.data, p); if (cb) cb() } }
  return { log, page, back: createBackdrop({ world, page }) }
}

test('画一次导成临时文件，写进 worldBg；画布缩到 0；再叫不重画', async () => {
  const { log, page, back } = rig()
  back.sync(); back.sync(); await tick()
  assert.equal(page.data.worldBg, 'wxfile://tmp/1.jpg')
  assert.equal(log.made.length, 1); assert.equal(log.made[0].width, 0); assert.equal(log.freed, 1); assert.equal(log.bind, 1)
  assert.equal(log.reduced, true, '画的是停着的那一帧，不会把闪电烘进去')
  back.sync(); await tick(); assert.equal(log.made.length, 1); assert.equal(log.set, 1)
})

test('本章天气换了重画，换回来直接用画过的', async () => {
  const { log, page, back } = rig()
  back.sync(); await tick(); page.wx = 'SNOW'; back.sync(); await tick()
  assert.equal(page.data.worldBg, 'wxfile://tmp/2.jpg'); assert.deepEqual(log.weather, ['', 'SNOW'])
  page.wx = ''; back.sync(); await tick(); assert.equal(page.data.worldBg, 'wxfile://tmp/1.jpg'); assert.equal(log.made.length, 2)
})

test('没导成：留底色，不塞 base64，下次再来', async () => {
  const { log, page, back } = rig({ fail: true })
  back.sync(); await tick(); assert.equal(page.data.worldBg, ''); assert.equal(log.made[0].width, 0)
  back.sync(); await tick(); assert.equal(log.made.length, 2)
  assert.doesNotMatch(fs.readFileSync(path.join(X, 'pages/playrun/story/backdrop.js'), 'utf8'), /toDataURL/)
})

test('导到一半离开页面：画布马上放，晚到的图不要', async () => {
  const { log, page, back } = rig({ hold: true })
  back.sync(); await tick(); assert.equal(log.made[0].width, 390)
  back.free(); assert.equal(log.made[0].width, 0); assert.equal(log.freed, 1)
  log.exports[0].success({ tempFilePath: 'late' }); assert.equal(page.data.worldBg, ''); assert.equal(log.freed, 1)
})

test('没开掷骰、城市、圣诞：不画', async () => {
  for (const o of [{ look: { dice: false } }, { handles: false }]) { const { log, back } = rig(o); back.sync(); await tick(); assert.equal(log.made.length, 0) }
  const { log, page, back } = rig({ xmas: true }); back.sync(); await tick(); assert.equal(page.data.worldBg, ''); assert.equal(log.made[0].width, 0)
})

test('真故事页：开了掷骰的赋值，重读不清空；没开的一直是空', async () => {
  const look = { style: 'SURVIVAL', palette: 'DEFAULT' }
  const seen = async (dice) => {
    // 出发页自己也烘一张，按谁叫的来数
    const w = await open({ dice, look }); let made = 0
    wx.getWindowInfo = () => ({ windowWidth: 390, windowHeight: 844 })
    wx.canvasToTempFilePath = (a) => { if (/story.backdrop\.js/.test(new Error().stack)) made += 1; setImmediate(() => a.success({ tempFilePath: 'wxfile://tmp/bg.jpg' })) }
    const got = [], set = w.page.setData; w.page.setData = (p, cb) => { if ('worldBg' in p) got.push(p.worldBg); set(p, cb) }
    await w.enter(); await sleep(120); w.page.loadData(); await sleep(120)
    const r = { bg: w.page.data.worldBg, got, made }; w.close(); return r
  }
  const on = await seen(true); assert.match(on.bg, /survival-default-story-|tmp\/bg\.jpg/); assert.ok(on.made <= 1); assert.equal(on.got[0], ''); assert.ok(on.got.slice(on.got.indexOf(on.bg)).every(Boolean), '重读一次不闪一下')
  const off = await seen(false); assert.equal(off.bg, ''); assert.ok(off.got.length && off.got.every((x) => x === '')); assert.equal(off.made, 0)
})

/* ---------- 有场景图的：换成压暗的那一张 ---------- */
const { store } = require(path.join(X, 'pages/playrun/components/run-pet/store.js'))
async function pic(style, palette, url) {
  const old = store.get; let give = null; store.get = () => new Promise((r) => { give = r })
  const { log, page, back } = rig({ look: { style, palette }, handles: style !== 'CYBER' }); page.data.lookCity = style === 'CYBER' ? 'street.jpg' : ''
  back.sync(); back.sync(); await tick(); const before = page.data.worldBg; if (give) give(url); await tick(); store.get = old
  return { log, page, back, before }
}
test('三套：不画，直接铺取下来的那一张，和掷骰同一个地方；城市的街景和片子收掉', async () => {
  for (const [l, p] of [['STARDUST', 'DEFAULT'], ['SURVIVAL', 'RED'], ['CYBER', 'BLUE']]) {
    const { log, page, back } = await pic(l, p, 'wxfile://pic.webp'), d = page.data
    assert.equal(d.worldBg, 'wxfile://pic.webp'); assert.equal(d.lookWorld, true); assert.equal(d.lookCity, ''); assert.match(d.worldFit, /background-size:[\d.]+px [\d.]+px;background-position:-?[\d.]+px -?[\d.]+px/); assert.equal(log.made.length, 0); assert.equal(back.top.length, 3)
    const n = log.set; back.sync(); await tick(); assert.equal(log.set, n, '重读一次不重写')
  }
})
test('没到、断网：先垫包里的小图，封面一刻都不露；走了以后晚到的不要', async () => {
  const old = store.get, base = global.wx, tiny = 'data:image/webp;base64,AAAA'
  for (const l of ['STARDUST', 'PAPER', 'SURVIVAL', 'CYBER']) {
    let give = null; store.get = () => new Promise((r) => { give = r }); const c = rig({ look: { style: l, palette: 'RED' } }); c.page.data.lookCity = 'cover-ff00ff.jpg'
    wx.getFileSystemManager = () => ({ readFile: (o) => { assert.match(o.filePath, /-red-s\.webp$/); o.success({ data: 'AAAA' }) } })
    c.back.sync(); await tick(); assert.equal(c.page.data.worldBg, tiny); assert.equal(c.page.data.lookCity, ''); assert.equal(c.back.mid.length, 3)
    give(null); await tick(); assert.equal(c.page.data.worldBg, tiny); assert.equal(c.log.made.length, 0)
    const n = c.log.set; c.back.sync(); await tick(); give('wxfile://late.webp'); await tick(); assert.equal(c.page.data.worldBg, 'wxfile://late.webp', '下次再来能取到'); assert.ok(c.log.set > n)
    const d = rig({ look: { style: l, palette: 'BLUE' } }); wx.getFileSystemManager = () => ({ readFile: (o) => o.fail() }); d.back.sync(); await tick(); d.back.free(); give('late'); await tick(); assert.equal(d.page.data.worldBg, '')
  }
  store.get = old; global.wx = base
})
test('真故事页，城市，主题有封面：从头到尾没有一次把封面写进底图', async () => {
  const PINK = 'https://cover.local/ff00ff.png', w = await open({ dice: true, look: { style: 'CYBER', palette: 'DEFAULT' }, body: (d) => { d.topicCover = PINK; d.chapters.forEach((c) => { c.cover = PINK }) } }), seen = [], set = w.page.setData
  w.page.setData = (p, cb) => { ['lookCity', 'worldBg'].forEach((k) => { if (k in p) seen.push(p[k]) }); set.call(w.page, p, cb) }
  await w.enter(); await sleep(120); w.page._stationImageCtx = { cover: PINK, topicCover: PINK, imgUrl: PINK }; w.page._syncCityFrame(); await sleep(60)
  assert.ok(seen.every((u) => !String(u).includes('ff00ff')), seen.join()); assert.equal(w.page.data.lookCity, ''); w.close()
})
