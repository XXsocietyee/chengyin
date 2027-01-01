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
  const page = { data: { worldBg: '' }, _look: Object.assign({ style: 'SURVIVAL', palette: 'WHITE', dice: true }, o.look), _lookKey: 'k', wx: '', _chapterWeather() { return this.wx }, _skyBind() { log.bind += 1 }, setData(p, cb) { log.set = (log.set || 0) + 1; Object.assign(this.data, p); if (cb) cb() } }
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
  const on = await seen(true); assert.match(on.bg, /tmp\/bg\.jpg/); assert.equal(on.made, 1); assert.equal(on.got[0], ''); assert.ok(on.got.slice(on.got.indexOf(on.bg)).every(Boolean), '重读一次不闪一下')
  const off = await seen(false); assert.equal(off.bg, ''); assert.ok(off.got.length && off.got.every((x) => x === '')); assert.equal(off.made, 0)
})

/* ---------- 四套都是平底（业主 12-24）：场景图一张不取、一次不铺 ---------- */
const { store } = require(path.join(X, 'pages/playrun/components/run-pet/store.js'))
const scene = require(path.join(X, 'pages/playrun/components/scene-pic/scene.js'))
test('四套五色：不取 story 图，不写 worldFit；城市留自己的平底色，不画图', async () => {
  const old = store.get, asked = []; store.get = (u) => { asked.push(u); return Promise.resolve('wxfile://pic.webp') }
  for (const style of ['STARDUST', 'PAPER', 'SURVIVAL', 'CYBER']) for (const palette of ['DEFAULT', 'RED', 'YELLOW', 'BLUE', 'WHITE']) {
    const { log, page, back } = rig({ look: { style, palette }, handles: style !== 'CYBER' }); back.sync(); await tick()
    assert.equal(page.data.worldBg, style === 'CYBER' ? '' : 'wxfile://tmp/1.jpg'); assert.equal(page.data.worldFit, undefined); assert.equal(log.made.length, style === 'CYBER' ? 0 : 1)
  }
  store.get = old; assert.deepEqual(asked, [])
})
test('进掷骰以前先取的那几张里没有 story', () => {
  const old = store.get, asked = []; store.get = (u) => { asked.push(u); return Promise.resolve('') }
  scene.early('PAPER', 'DEFAULT'); store.get = old
  assert.equal(asked.length, 3); assert.ok(asked.every((u) => !/-story-/.test(u)))
})
test('真故事页，城市，主题有封面：从头到尾没有一次把封面写进底图', async () => {
  const PINK = 'https://cover.local/ff00ff.png', w = await open({ dice: true, look: { style: 'CYBER', palette: 'DEFAULT' }, body: (d) => { d.topicCover = PINK; d.chapters.forEach((c) => { c.cover = PINK }) } }), seen = [], set = w.page.setData
  w.page.setData = (p, cb) => { ['lookCity', 'worldBg'].forEach((k) => { if (k in p) seen.push(p[k]) }); set.call(w.page, p, cb) }
  await w.enter(); await sleep(120); w.page._stationImageCtx = { cover: PINK, topicCover: PINK, imgUrl: PINK }; w.page._syncCityFrame(); await sleep(60)
  assert.ok(seen.every((u) => !String(u).includes('ff00ff')), seen.join()); assert.equal(w.page.data.lookCity, ''); w.close()
})

test('续玩预烘的文件进故事沿用，同尺寸同天气一份，临时画布归零',async t=>{
  const {log,page}=rig()
  const world={handles:()=>true}
  const ground=require('../../../pages/playrun/story/ground')
  const story=require('../../../pages/playrun/story/look')
  t.mock.method(ground,'open',()=>({w:454,h:908,paint(){},free(){log.freed++}}))
  const look = page._look
  const path = await story.prepare(world,look,'RAIN')
  assert.equal(path,'wxfile://tmp/1.jpg')
  assert.equal(log.freed,1)
  assert.equal(log.made[0].width,0)
  assert.equal(await story.prepare(world,look,'RAIN'),path)
  assert.equal(log.made.length,1)
})
