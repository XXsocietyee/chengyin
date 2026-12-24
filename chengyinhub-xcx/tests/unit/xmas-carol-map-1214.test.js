'use strict'

/* 2026-12-14 业主:「圣诞颂歌一开始的地图页很丑,尤其只有一条路线的城。选路线不需要地图,只有多条路线才需要。
   地图转场生硬,路线颜色太亮,路线一段一段的不连贯。」
   · 一条路线的城:点城直接去这条路线的主题页,城市页也不露地图(旧链接 redirectTo);
   · 多条路线:两层镜头一推一淡(--cy-ease-standard),每条路线一根连续折线,低饱和配色。 */
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const XCX = path.resolve(__dirname, '../..')
const read = (rel) => fs.readFileSync(path.join(XCX, rel), 'utf8')
const picker = require('../../subpackageJourney/pages/xmas/xmas-picker.js')

function loadMap() {
  let def
  const prevC = global.Component, prevWx = global.wx
  global.Component = (d) => { def = d }
  global.wx = { createSelectorQuery() { return { in() { return this }, select() { return this }, boundingClientRect() { return this }, exec() {} } } }
  const file = require.resolve('../../subpackageJourney/components/xmas-map/index.js')
  delete require.cache[file]
  require(file)
  global.Component = prevC; global.wx = prevWx
  return def
}

function hsl(hex) {
  const [r, g, b] = [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16) / 255)
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2
  return { s: mx === mn ? 0 : (mx - mn) / (1 - Math.abs(2 * l - 1)), l }
}

test('每座城一张票(2026-12-18):点城直接去这座城的主题页(第一条区域),开局再选一带', () => {
  for (const c of picker.cities()) assert.equal(picker.soloRouteUrl(c), '/pages/topic/index/index?id=' + c.routes[0].topicId, c.id)
  assert.equal(picker.soloRouteUrl(null), '')
  const home = read('subpackageJourney/pages/xmas/index.js')
  assert.match(home, /picker\.soloRouteUrl\(picker\.city\(id\)\) \|\| '\/subpackageJourney\/pages\/xmas\/city\/index\?city='/)
  const js = read('subpackageJourney/pages/xmas/city/index.js')
  assert.match(js, /this\._solo = picker\.soloRouteUrl\(c\)/)
  assert.match(js, /if \(this\._solo && !this\._bookFirst\) \{[\s\S]*?wx\.redirectTo\(\{ url: this\._solo \}\)/)
  assert.match(read('subpackageJourney/pages/xmas/city/index.wxml'), /wx:if="\{\{found && !solo\}\}" class="xc-sheet"/)
})

test('路线配色低饱和:面板卡、地图折线、起点字母同一色,不再用原型霓虹色', () => {
  const OLD = ['#7CC8FF', '#FF8FB1', '#B9A2FF', '#7FE3C4']
  for (const t of picker.ROUTE_TONES) {
    const { s, l } = hsl(t)
    assert.ok(s <= 0.55, t + ' 饱和度 ' + s.toFixed(2))
    assert.ok(l >= 0.6 && l <= 0.82, t + ' 亮度 ' + l.toFixed(2))
    assert.ok(!OLD.includes(t))
  }
  const c = picker.city('hk')
  const m = picker.mapSlot(c, -1, {}, 300, 88)
  picker.routeCards(c).forEach((r, i) => {
    assert.equal(r.colour, picker.ROUTE_TONES[i])
    assert.equal(m.routes[i].colour, r.colour)
    assert.equal(m.starts[i].colour, r.colour)
    assert.equal(picker.routeDetail(c, i).colour, r.colour)
  })
  const css = read('subpackageJourney/components/xmas-map/index.wxss')
  assert.doesNotMatch(css, /box-shadow:0 0 8px 4px var\(--rc\)/, '原型整圈光晕去掉')
})

test('每条路线一根连续折线(一张 SVG、圆角接头),不再逐段画旋转方块;点线热区仍是 44px', () => {
  const def = loadMap()
  const c = picker.city('hk')
  const meta = { routes: c.routes.map((r) => r.id) }
  const view = { center: [114.168, 22.288], zoom: 12.8, bearing: 0, padding: { top: 110, bottom: 330, left: 0, right: 0 }, W: 390, H: 844 }
  meta.all = view
  c.routes.forEach((_, i) => { meta['r' + i] = Object.assign({}, view, { zoom: 14, padding: {} }) })
  const inst = Object.assign({ data: JSON.parse(JSON.stringify(def.data)), setData(o, cb) { Object.assign(this.data, o); if (cb) cb() } }, def.methods)
  const slot = picker.mapSlot(c, -1, {}, 330, 88)
  Object.assign(inst.data, { city: 'hk', trees: slot.trees, routes: slot.routes, sel: -1 })
  inst._meta = meta; inst._base = 'B/'; inst._box = { w: 390, h: 844 }; inst._reduced = true
  inst._layout()
  const cam = inst.data.cams.find((x) => x.on)
  assert.equal(cam.routes.length, c.routes.length)
  cam.routes.forEach((r, i) => {
    const svg = Buffer.from(r.src.split(',')[1], 'base64').toString()
    assert.match(svg, /stroke-linejoin='round'/); assert.match(svg, /stroke-linecap='round'/)
    const lines = svg.match(/<polyline points='([^']+)'/g)
    assert.equal(lines.length, 3, '奶油边 / 深蓝芯 / 色线三层,同一组点')
    assert.equal(new Set(lines).size, 1)
    assert.ok(lines[0].split(' ').length >= c.routes[i].line.length - 2, '整条路线一根线')
    assert.match(svg, new RegExp("stroke='" + picker.ROUTE_TONES[i] + "'"))
  })
  const wxml = read('subpackageJourney/components/xmas-map/index.wxml')
  assert.doesNotMatch(wxml, /xr__c|xr__k|xr__l/)
  assert.match(wxml, /class="xm__rt/)
  assert.match(read('subpackageJourney/components/xmas-map/index.wxss'), /\.xr__hit \{[^}]*height:44px/)
})

test('换镜头:旧层推出淡出、新层从反向变换推回;曲线只读 --cy-ease-*', () => {
  const def = loadMap()
  const c = picker.city('mo')
  const meta = { all: { center: [113.56, 22.15], zoom: 12.5, bearing: 0, padding: { top: 110, bottom: 330 }, W: 390, H: 844 } }
  c.routes.forEach((_, i) => { meta['r' + i] = { center: [113.55 + i * 0.01, 22.14], zoom: 14, bearing: 0, padding: {}, W: 390, H: 844 } })
  const timers = []
  const prevST = global.setTimeout
  global.setTimeout = (f) => { timers.push(f); return timers.length }
  try {
    const inst = Object.assign({ data: JSON.parse(JSON.stringify(def.data)), setData(o, cb) { Object.assign(this.data, o); if (cb) cb() } }, def.methods)
    const put = (sel) => { const s = picker.mapSlot(c, sel, {}, 330, 88); Object.assign(inst.data, { city: 'mo', trees: s.trees, routes: s.routes, sel }) }
    inst._meta = meta; inst._base = 'B/'; inst._box = { w: 390, h: 844 }
    put(-1); inst._layout()
    assert.equal(inst.data.cams[0].on, false, '首次:等底图加载再淡入')
    inst.onCamLoad({ currentTarget: { dataset: { id: 'a' } } })
    assert.deepEqual([inst.data.cams[0].on, inst.data.cams[0].anim, inst.data.cams[0].intro], [true, true, true])
    put(1); inst._layout()
    const b = inst.data.cams[1]
    assert.equal(b.on, false); assert.notEqual(b.tf, 'translate(0px, 0px) scale(1, 1)')
    assert.equal(inst.data.marks.find((t) => t.n > 0), undefined, '标记等新层起步才换')
    inst.onCamLoad({ currentTarget: { dataset: { id: 'b' } } })
    const [a2, b2] = inst.data.cams
    assert.deepEqual([b2.on, b2.anim, b2.tf], [true, true, 'translate(0px, 0px) scale(1, 1)'])
    assert.equal(a2.on, false); assert.ok(a2.anim); assert.match(a2.tf, /scale\(\d/)
    assert.ok(inst.data.marks.some((t) => t.n > 0))
    assert.ok(b2.routes.some((r) => r.off) && b2.routes.filter((r) => !r.off).length === 1)
  } finally { global.setTimeout = prevST }
  const css = read('subpackageJourney/components/xmas-map/index.wxss')
  assert.ok(!/cubic-bezier\(/.test(css.replace(/\/\*[\s\S]*?\*\//g, '')))
  assert.match(css, /\.xm__cam\.anim \{ transition:transform 1s var\(--cy-ease-standard\), opacity 1s var\(--cy-ease-standard\); \}/)
  assert.match(css, /\.xmk \{[^}]*transition:transform 1s var\(--cy-ease-standard\)/)
  assert.match(css, /\.xm__cam\.intro \.xm__rt \{ transition-delay:calc\(\.25s \+ var\(--i\) \* 120ms\); \}/)
  assert.match(css, /\.xm--rm \.xm__cam, \.xm--rm \.xm__rt/)
})

test('城市地图写着底图数据出处,地图出不来时不写', () => {
  assert.match(read('subpackageJourney/pages/xmas/city/index.wxml'), /<text wx:if="\{\{mapSlot && !nomap\}\}" class="xc-osm">© OpenStreetMap<\/text>/)
  assert.match(read('subpackageJourney/pages/xmas/city/index.wxss'), /\.xc-osm \{[^}]*env\(safe-area-inset-bottom\)[^}]*pointer-events: none/)
})
