// cloud-1209 looks2 移植(PR #73 xfer/looks2 里 master 还没有的三件):
//   · 城市街景静帧按章轮换(city-bg.frameForChapter + play-look._syncCityFrame,进章时同步)
//   · 故事地图相机飞入(play-look _mapFlyIn / onStoryMapUpdated:全景 → 停一拍 → 平移到下一站并按真实比例拉近一级;平面,不倾斜不旋转)
// 用例改写自 xfer/looks2 的 looks-wave2-xfer-20261207.test.js 对应两条。
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const test = require('node:test')

const ROOT = path.resolve(__dirname, '../..')
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8')

test('城市静帧按章轮换:第 i 章取第 i % 3 帧;不是城市不动;外观落定与进章时同步', () => {
  const cb = require('../../pages/play/utils/city-bg.js')
  const cards = [{ id: 11 }, { id: 12 }, { id: 13 }, { id: 14 }]
  assert.equal(cb.frameForChapter(cards, 13), 2)
  assert.equal(cb.frameForChapter(cards, '14'), 3)
  assert.equal(cb.frameForChapter(cards, 99), 0)
  assert.equal(cb.frameForChapter(null, 1), 0)
  const m = require('../../pages/play/utils/play-look.js').methods()
  const page = Object.assign({ data: { chapterCards: cards, chapter: { id: 14 }, lookCity: '' }, setData(p) { Object.assign(this.data, p) } }, m)
  page._look = { style: 'CYBER', palette: 'RED', params: {} }
  page._syncCityFrame()
  assert.equal(page.data.lookCity, cb.BASE + 'city-red-0.jpg', '第 4 章 → 3 % 3 = 第 0 帧')
  page.data.chapter = { id: 12 }; page._syncCityFrame()
  assert.equal(page.data.lookCity, cb.BASE + 'city-red-1.jpg')
  page._look = { style: 'PAPER', params: {} }; page.data.lookCity = 'x'; page._syncCityFrame()
  assert.equal(page.data.lookCity, 'x', '纸本不碰街景')
  page._look = { style: 'CYBER', palette: 'RED', legacy: true }; page._syncCityFrame()
  assert.equal(page.data.lookCity, 'x', '老主题不碰')
  assert.match(read('subpackagePass/play/utils/theme-backpack-ops.js'), /_enterThemeChapter\(\) \{\n\s+if \(typeof this\._syncCityFrame === 'function'\) this\._syncCityFrame\(\);/)
  assert.match(read('pages/play/utils/play-look.js'), /this\._applyMapLook\(look\);\n\s+this\._syncCityFrame\(\);/)
})

test('故事地图相机飞入:先框全景,地图铺好后停一拍,平移到下一站并按真实比例拉近一级;不倾斜不旋转', () => {
  const PL = require('../../pages/play/utils/play-look.js')
  const realST = global.setTimeout, realCT = global.clearTimeout
  const timers = []
  global.setTimeout = (fn, ms) => { timers.push({ fn, ms }); return 1 }
  global.clearTimeout = () => {}
  try {
    const moves = [], zooms = []
    const map = {
      getMapContext: () => ({ moveToLocation: (o) => { moves.push([o.latitude, o.longitude]); o.complete() }, getScale: (o) => o.success({ scale: 13.6 }) }),
      zoomTo: (s) => zooms.push(s),
    }
    const page = Object.assign({ data: { storyMap: true, reducedMotion: false, teamFollowKey: '', nextNode: { lat: 31.2, lng: 121.4 } }, selectComponent: (id) => (id === '#storyMap' ? map : null) }, PL.methods())
    for (const d of [{ reducedMotion: true }, { teamFollowKey: 'u1' }, { nextNode: { lat: 0, lng: 0 } }, { nextNode: null }]) {
      Object.assign(page.data, { reducedMotion: false, teamFollowKey: '', nextNode: { lat: 31.2, lng: 121.4 } }, d)
      page._mapFlyIn(); assert.equal(page._flyPlan, null, JSON.stringify(d))
    }
    Object.assign(page.data, { reducedMotion: false, teamFollowKey: '', nextNode: { lat: '31.2', lng: '121.4' } })
    page._mapFlyIn()
    page.onStoryMapUpdated()
    page.onStoryMapUpdated()
    assert.equal(timers.length, 1, '只飞一次')
    assert.equal(timers[0].ms, PL.FLY_HOLD_MS)
    timers[0].fn()
    assert.deepEqual(moves, [[31.2, 121.4]])
    assert.deepEqual(zooms, [15], '按框完全线后的真实比例(13.6 → 14)再拉近一级')
    page.data.reducedMotion = true; page._mapFlyIn(); page.onStoryMapUpdated()
    assert.equal(timers.length, 1, '降低动态不飞')
    page.data.reducedMotion = false; page._mapFlyIn(); page.data.storyMap = false; page.onStoryMapUpdated(); timers[1].fn()
    assert.equal(moves.length, 1, '地图已关不飞')
  } finally { global.setTimeout = realST; global.clearTimeout = realCT }
  assert.match(read('pages/play/index.wxml'), /<free-map class="story-map__map" wx:elif="\{\{storyMap\}\}" id="storyMap" bindupdated="onStoryMapUpdated"/)
  const fly = read('pages/play/utils/play-look.js'); const body = fly.slice(fly.indexOf('_mapFlyIn() {'), fly.indexOf('_applyMapLook(look) {'))
  assert.ok(!/skew|rotate|bearing|setTilt/i.test(body), '平面俯视')
  assert.match(read('pages/play/index.js'), /sessionToolsOpen: false \}, \(\) => this\._mapFlyIn\(\)\);/)
})

test('free-map zoomTo:夹在 12–19,非法值不动', () => {
  let def
  const realC = global.Component
  global.Component = (d) => { def = d }
  try { require('../../components/cy/free-map/index.js') } catch (e) { /* 组件依赖的 wx 运行时缺失时只取定义 */ } finally { global.Component = realC }
  assert.ok(def && def.methods && typeof def.methods.zoomTo === 'function')
  const calls = []
  const ctx = { setData: (p) => calls.push(p._scale) }
  def.methods.zoomTo.call(ctx, 25); def.methods.zoomTo.call(ctx, 3); def.methods.zoomTo.call(ctx, 15.4); def.methods.zoomTo.call(ctx, 'x')
  assert.deepEqual(calls, [19, 12, 15])
})
