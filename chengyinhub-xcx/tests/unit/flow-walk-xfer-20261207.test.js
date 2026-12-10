'use strict'
/* xfer-20261207 FLOW 车道:边走边听 / 罗盘针与「到了」/ 地图只看这一段 / 出发前读数 / 答对记号 / 票夹。
 * 原型 web/src/world/walk.js · map.js chapterLeg · core.js showBrief · home.js;这里钉行为,不钉颜色(颜色归 LOOKS)。 */
const test = require('node:test')
const { zhSource } = require('../helpers/i18n-zh-source.js')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ROOT = path.resolve(__dirname, '../..')
const read = (p) => zhSource(path.join(ROOT, p))
const flow = require('../../pages/play/utils/flow-walk.js')
const tickets = require('../../pages/topic/utils/ticket-stack.js')

const ME = { latitude: 31.2304, longitude: 121.4737, accuracy: 10 }
const north = (m) => ({ lat: 31.2304 + m / 111195, lng: 121.4737 })
const nodes = [
  Object.assign({ nodeId: 1, name: '霍山路', chapterId: 'c1', done: true, doneAt: 100 }, north(-300)),
  Object.assign({ nodeId: 2, name: '名单墙', chapterId: 'c1', done: false, address: '长阳路 62 号' }, north(400)),
  Object.assign({ nodeId: 3, name: '提篮桥', chapterId: 'c2', done: false }, north(900)),
  { nodeId: 4, name: '故事玩法', chapterId: 'c1', done: false, lat: '', lng: '' },
]
const chapter = { id: 'c1', idxLabel: '第一章', name: '下午三点' }

test('边走边听:章节牌、本章真实进度(只数带坐标的站)、下一站距离与步行分钟、箭头指向', () => {
  const v = flow.walkView({ chapter, nodes, nextNode: nodes[1], loc: ME, heading: 0 })
  assert.deepEqual(v.plate, { k: '第一章', t: '下午三点' })
  assert.equal(v.progress.done, 1)
  assert.equal(v.progress.total, 2, '故事玩法没坐标,不算要走的站')
  assert.equal(v.progress.text, '本章 1 / 2 站')
  assert.equal(v.next.name, '名单墙')
  assert.ok(Math.abs(v.next.meters - 400) <= 2)
  assert.equal(v.next.distText, '400 米')
  assert.equal(v.next.minText, '步行约 5 分钟', '80 米/分钟,与地点卡同口径')
  assert.equal(v.next.needle, 0, '正北、人朝北 → 箭头朝上')
  assert.equal(v.state, 'walking')
  assert.equal(flow.walkView({ chapter, nodes, nextNode: nodes[1], loc: ME, heading: 90 }).next.needle, 270, '人朝东 → 箭头指向左')
})

test('边走边听:50 米内 = 到了;没定位给地址;没有下一站 = 这一章走完', () => {
  const here = flow.walkView({ chapter, nodes, nextNode: Object.assign({}, nodes[1], north(30)), loc: ME })
  assert.equal(here.state, 'here')
  assert.equal(here.next.arrived, true)
  assert.equal(here.next.distText, '到了')
  const noloc = flow.walkView({ chapter, nodes, nextNode: nodes[1], loc: null })
  assert.equal(noloc.state, 'noloc')
  assert.equal(noloc.next.meters, null)
  assert.equal(noloc.next.address, '长阳路 62 号')
  assert.equal(flow.walkView({ chapter, nodes, nextNode: null, loc: ME }).state, 'done')
})

test('罗盘:针指向下一站(没开朝向 = 正北朝上),50 米内写「到了」,没有坐标就不出', () => {
  const far = flow.compassView(ME, nodes[1], 0)
  assert.equal(far.state, 'far')
  assert.equal(far.needle, 0)
  assert.equal(far.text, '400 米')
  const here = flow.compassView(ME, Object.assign({}, nodes[1], north(20)), 0)
  assert.deepEqual([here.state, here.text], ['here', '到了'])
  assert.deepEqual(flow.compassView(ME, nodes[3], 0), { needle: null, state: '', text: '' })
  assert.equal(flow.compassView(null, nodes[1], 0).needle, null)
})

test('地图只看这一段:本章走过的打勾,下一站高亮,线只连上一站 → 下一站', () => {
  const fm = nodes.filter((n) => n.lat).map((n, i) => ({ nodeId: n.nodeId, num: i + 1, state: 'restricted', lat: n.lat, lng: n.lng, imgUrl: '' }))
  const leg = flow.legView({ nodes, fmNodes: fm, nextNode: nodes[1], chapter })
  assert.equal(leg.on, true)
  assert.deepEqual(leg.nodes.map((n) => [n.nodeId, n.state, n.num]), [[1, 'completed', 1], [2, 'target', 2]])
  assert.equal(leg.polyline.length, 1)
  assert.equal(leg.polyline[0].points.length, 2)
  assert.equal(leg.prevName, '霍山路')
  // 新一章的第一站:本章还没走过,上一段从上一章最后走过的那站接
  const leg2 = flow.legView({ nodes, fmNodes: fm, nextNode: nodes[2], chapter: { id: 'c2' } })
  assert.deepEqual(leg2.nodes.map((n) => [n.nodeId, n.state]), [[1, 'completed'], [3, 'target']])
  assert.equal(flow.legView({ nodes, fmNodes: fm, nextNode: null, chapter }).on, false, '走完了回到全程(结算回看画在全程上)')
})

test('出发前:路线读数有才出 + 第一站', () => {
  const b = flow.briefView({ nodes, km: 2.46, minutes: 75 })
  assert.deepEqual(b.stats, [{ v: '3', k: '站' }, { v: '2.5', k: '公里' }, { v: '75', k: '分钟' }])
  assert.deepEqual(b.first, { name: '名单墙', address: '长阳路 62 号' })
  assert.deepEqual(flow.briefView({ nodes: [] }), { stats: [], first: null })
})

test('入口胶囊:往下读收起,往回或到顶放开;只在变化时返回', () => {
  const s = { last: 0, acc: 0, min: false }
  assert.equal(flow.pillTuck(s, 100, 3000, 700), true)
  assert.equal(flow.pillTuck(s, 200, 3000, 700), null)
  assert.equal(flow.pillTuck(s, 150, 3000, 700), false)
  assert.equal(flow.pillTuck(s, 400, 3000, 700), true)
  assert.equal(flow.pillTuck(s, 2290, 3000, 700), false, '到底放开')
})

function host(extra) {
  const page = Object.assign({ data: Object.assign(JSON.parse(JSON.stringify(flow.data)), { chapterFull: true, chapter: Object.assign({ audioUrl: '' }, chapter), nodes, nextNode: nodes[1], fmNodes: [], reducedMotion: true }, extra || {}),
    setData(patch, cb) { for (const k of Object.keys(patch)) { const keys = k.split('.'); let o = this.data; while (keys.length > 1) o = o[keys.shift()]; o[keys[0]] = patch[k] } cb && cb() } }, flow.methods())
  return page
}

test('边走边听:开 / 关 / 到站轻震两下(每站一次,没有声音)/「开始这一站」回到故事流里那张卡', () => {
  const buzz = []
  global.wx = { vibrateShort: (o) => buzz.push(o.type), openLocation: () => {} }
  try {
    const page = host()
    page._loc = ME
    page.openWalk()
    assert.equal(page.data.walk.show, true)
    assert.equal(page.data.walk.view.next.name, '名单墙')
    assert.deepEqual(buzz, [], '400 米外不震')
    page._loc = { latitude: north(300).lat, longitude: 121.4737 }
    page._onFlowLocation()
    assert.deepEqual(buzz, ['light'], '150 米内轻震一下')
    page._loc = { latitude: north(380).lat, longitude: 121.4737 }
    page._onFlowLocation()
    page._onFlowLocation()
    // AUDIT-SYSTEM:业主 12-09 触感照原型 walk.js:101 [30,60,30] → 两下 medium,间隔 90ms
    assert.equal(buzz.filter((t) => t === 'medium').length, 1, '到了先震一下,90ms 后第二下(定时器)')
    assert.equal(page.data.flowCompass.text, '到了')
    page.onWalkStart()
    assert.equal(page.data.walk.show, false, '减少动态效果:立即关')
    assert.equal(page.data.chapterGameAnchor, 'chapter-game-2')
    page._stopFlow()
  } finally { delete global.wx }
})

test('导航去这里:交给微信地图,坐标原样(节点本来就是 GCJ-02)', () => {
  const src = read('pages/play/index.js')
  assert.match(src, /openNextStopNav\(\) \{[\s\S]{0,200}wx\.openLocation\(\{ latitude: Number\(n\.lat\), longitude: Number\(n\.lng\)/)
  const wxml = read('pages/play/index.wxml')
  assert.match(wxml, /bindtap="openNextStopNav"[^>]*>导航去这里</)
  assert.match(wxml, /nodes="\{\{storyLeg\.on && !storyLeg\.all \? storyLeg\.nodes : fmNodes\}\}"/)
})

test('页面钩子只有几行:定位回调 / rebuild / 滚动 / 收尾 都接上,不新开定位', () => {
  const src = read('pages/play/index.js')
  assert.match(src, /if \(typeof that\._onFlowLocation === 'function'\) that\._onFlowLocation\(\);/)
  assert.match(src, /this\._refreshNavRim\(\); if \(this\._flowSync\) this\._flowSync\(\);/)
  assert.match(src, /onChapterScroll\(e\) \{ this\.onStoryScroll\(e\); if \(this\._flowScroll\) this\._flowScroll\(e\); \}/)
  assert.match(src, /this\._stopTopbar\(\); if \(this\._stopFlow\) this\._stopFlow\(\);/)
  const mod = read('pages/play/utils/flow-walk.js').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
  assert.doesNotMatch(mod, /getLocation|startLocationUpdate|onLocationChange/, '只读页面已有的 this._loc')
  assert.doesNotMatch(mod, /createInnerAudioContext|playVoice|chime/, '业主规则:没有提示音')
})

test('组件:44px 以上带字的按钮;减少动态效果即时;只动 transform / opacity;无 @keyframes', () => {
  const wxml = read('pages/play/components/walk-mode/index.wxml')
  const wxss = read('pages/play/components/walk-mode/index.wxss')
  for (const m of wxml.matchAll(/<view class="wk__btn[^"]*"[^>]*>/g)) {
    assert.match(m[0], /aria-role="button"/)
    assert.match(m[0], /aria-label="/)
    assert.match(m[0], /hover-class="cy-pressed"/)
  }
  assert.match(wxss, /\.wk__btn \{ min-width: 88rpx; min-height: 88rpx;/)
  // proto-1208 READ:原型边走边听没有进度条(walk.js openWalk),这一屏只剩箭头有过渡
  assert.match(wxss, /\.wk--still, \.wk--still \.wk__arrow \{ transition: none; \}/)
  for (const f of ['pages/play/components/walk-mode/index.wxss', 'pages/play/flow.wxss', 'pages/topic/tickets/index.wxss', 'pages/playkit/style/answer-skin.wxss']) {
    const css = read(f).replace(/\/\*[\s\S]*?\*\//g, '')
    assert.doesNotMatch(css, /@keyframes/, f)
    for (const t of css.matchAll(/transition:\s*([^;}]+)/g)) {
      if (/none/.test(t[1])) continue
      for (const part of t[1].split(/,(?![^(]*\))/)) assert.match(part.trim(), /^(transform|opacity|background|var\()/, f + ' 只过渡 transform / opacity:' + part)
    }
  }
})

test('答对记号:每种外观给一套变量,qa 选项尾标读它;减少动态效果时时长归零', () => {
  const css = read('pages/play/flow.wxss')
  for (const look of ['stardust', 'paper', 'survival', 'cyber']) assert.match(css, new RegExp('\\.look--' + look + '\\{ --pk-ans-r:'))
  assert.match(css, /\.play--reduced-motion\{ --pk-ans-dur:0ms; \}/)
  assert.match(read('pages/playkit/components/playkit-qa/index.wxss'), /@import "\/pages\/playkit\/style\/answer-skin\.wxss";/)
})

test('阅读面:本章站列在章名后,章节图插在两段正文之后、站点卡之前', () => {
  const route = flow.readingRoute(nodes, 'c1')
  assert.equal(route.stops.length, 2)
  assert.equal(route.stops[0].name, '霍山路')
  assert.equal(route.stops[0].done, true)
  assert.equal(route.stops[0].n, 1)
  assert.equal(route.stops[1].now, true)
  assert.equal(route.stops[1].n, 2)
  assert.ok(route.minutes >= 1)
  // proto-1208 READ(lead r2):原型 chapterRoute 列本章所有站,不看坐标;整条线都没坐标时照样列出来
  assert.equal(flow.readingRoute([{ nodeId: 9, name: '没坐标', lat: '', lng: '' }], 'c1').stops.length, 1)
  const items = [{ kind: 'text', text: '第一段' }, { kind: 'text', text: '第二段' }, { kind: 'text', text: '第三段' }, { kind: 'game' }]
  flow.placeChapterCover(items, { kind: 'cover', url: 'a.jpg' })
  assert.deepEqual(items.map((it) => it.kind), ['text', 'text', 'cover', 'text', 'game'])
  const early = [{ kind: 'text', text: '只有一段' }, { kind: 'kit' }]
  flow.placeChapterCover(early, { kind: 'cover' })
  assert.deepEqual(early.map((it) => it.kind), ['text', 'cover', 'kit'])
  const wxml = read('pages/play/index.wxml')
  const head = wxml.indexOf('class="chh"')
  const routeAt = wxml.indexOf('本章要走')
  const cover = wxml.indexOf("item.kind === 'cover'")
  assert.ok(head > 0 && routeAt > head && cover > routeAt)
  assert.match(read('pages/play/index.js'), /placeChapterCover/)
})

test('票夹:接口一行 → 一张票;展开那张占整高,其余一条;入口在首页、页面在 pages/topic 分包', () => {
  const t = tickets.toTicket({ id: 9914601, name: '一猫三主', cover: 'a.jpg,b.jpg', city: '上海市', productType: 1, averageRating: 4.86, ratingTotal: 12, signupCount: 30, totalMileage: 2.4 }, 0)
  assert.equal(t.no, 'No.001')
  assert.equal(t.cover, 'a.jpg')
  assert.equal(t.city, '上海')
  assert.equal(t.kind, '') // proto/home-1208:原型票面这里是外观名(home.js:21),没有「城市定向」;外观名由详情到了以后 withInfo 补
  assert.deepEqual(t.stats, [{ v: '2.4', k: '公里' }, { v: '4.9', k: '评分' }])
  assert.equal(t.live, '30 人已报名')
  const lay = tickets.layout(3, 1)
  assert.deepEqual(lay.rows.map((r) => [r.y, r.on]), [[0, false], [tickets.STRIP + tickets.GAP, true], [tickets.STRIP + tickets.GAP + tickets.FULL + tickets.GAP, false]])
  assert.equal(lay.rows[1].z, 20)
  const app = JSON.parse(read('app.json'))
  assert.ok(app.subPackages.find((s) => s.root === 'pages/topic').pages.includes('tickets/index'))
  assert.ok(!app.pages.some((p) => /tickets/.test(p)), '主包已满,不进主包')
  assert.match(read('pages/index/index.wxml'), /bindtap="goTickets"/)
  assert.match(read('pages/index/index.js'), /goTickets\(\) \{ wx\.navigateTo\(\{ url: '\/pages\/topic\/tickets\/index\?city=/)
})
