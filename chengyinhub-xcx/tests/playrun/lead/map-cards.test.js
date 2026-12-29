'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const lead = require('../../../pages/play/utils/dice-lead.js')
const { component } = require('../story-page/mount.js')
const draw = require('../story-page/film-draw.js')
const card = path.join(draw.X, 'pages/play/dice-card.wxml')
const map = path.join(draw.X, 'components/cy/free-map/index')
const tpl = draw.load(card)
tpl.tree = tpl.tpl.stopCard
const flatten = rows => rows.flatMap(r => [r, ...flatten(r[3] || [])])
function render(m, mapOn, look = 'stardust') {
  const rows = flatten(draw.tree(card, { m, mapOn, look, reducedMotion: true }, () => null))
  return name => rows.filter(r => (r[2].class || '').split(' ').includes(name))
}

test('无图卡只显示站名，导航只用公开地址', () => {
  for (const on of [false, true]) {
    const nodeId = 1, chapterId = 2
    const n = { nodeId, chapterId, lat: nodeId, lng: chapterId, name: String(nodeId) }
    const dice = { on, seat: { id: nodeId, see: true } }
    const data = { dice, topicId: 1, carol: false, chapter: { id: chapterId }, nodes: [n], nextNode: n }
    const p = { data, _diceSet(v) { Object.assign(dice, v) },
      setData(v) { for (const k in v) dice[k.slice(5)] = v[k] } }
    for (const [address, hidden, title] of [[String(chapterId), false, String(chapterId)], [String(chapterId), true, n.name], ['', false, n.name]]) {
      n.address = address
      n.addressHidden = hidden
      lead.methods._leadLay.call(p)
      for (const m of [dice.leads[chapterId], dice.cards[nodeId]]) {
        const find = render(m, true)
        assert.equal(find('dc-title')[0][3][0][2], n.name)
        assert.equal(m.mapTitle || m.name, title)
        assert.equal(find('dc-sub').length, 0)
        assert.equal(m.name, n.name)
      }
    }
  }
})

test('四套外观没有地图时都不画假路、图钉或空白占位', () => {
  const pin = { lat: 1, lng: 2 }
  for (const look of ['paper', 'survival', 'cyber', 'stardust']) for (const ready of [false, true]) {
    const find = render({ place: true, pin, goMap: true }, ready, look)
    assert.deepEqual(find('dc-live'), find('dc-bare'))
    assert.equal(find('dc-field').length, 1)
    assert.deepEqual(find('dc-field'), find('dc-copy'), '角宠避让的是站名，没有另占一块空位')
    for (const name of ['dc-map', 'dc-grid', 'dc-pin']) assert.equal(find(name).length, 0)
    assert.equal(find('dc-go').length, 2)
    assert.equal(find('dc-' + look).length, 1)
  }
})

test('大图保留主题和步行点列，不再注入站卡遮罩', () => {
  const points = [0, 1, 2].map(i => ({ latitude: i, longitude: i }))
  const line = { points, width: 4 }
  const attrs = draw.load(map).tree[0].kids.find(n => n.tag === 'map').attrs
  assert.equal(attrs.polygons, '{{mapPolygons}}')
  assert.equal(attrs['layer-style'], '{{layerStyle}}')
  for (const tone of ['black', '2077', 'paper', 'white', '']) {
    const c = component(map, { tone, mapPolyline: [line] })
    c._mergeLines()
    assert.deepEqual(c.data.lines[0].points, points)
    assert.equal(c.data.stopShade, undefined)
    assert.equal(line.zIndex, undefined)
    c.gone()
  }
})
