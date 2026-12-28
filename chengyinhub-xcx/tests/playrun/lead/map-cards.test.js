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
function render(m, mapOn, past = false) {
  const rows = flatten(draw.tree(card, { m, mapOn, past, look: 'stardust', reducedMotion: true }, () => null))
  return name => rows.filter(r => (r[2].class || '').split(' ').includes(name))
}

test('两卡只提升公开地点，隐藏或空白时回退且不重复', () => {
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
        assert.equal(find('dc-title')[0][3][0][2], title)
        assert.equal(find('dc-sub').length, 0)
        assert.equal(m.name, n.name)
      }
    }
  }
})

test('到站针先于地图，减动保留底纹，挂载后仍只有一枚', () => {
  const pin = { lat: 1, lng: 2 }
  for (const ready of [false, true]) {
    const find = render({ place: true, pin }, ready)
    assert.equal(find('dc-grid').length, 1)
    assert.equal(find('dc-pin').length, 1)
    assert.equal(find('dc-map').length, Number(ready))
    assert.equal(render({ lead: true, pin }, ready)('dc-pin').length, 0)
  }
  const attrs = draw.load(map).tree[0].kids.find(n => n.tag === 'map').attrs
  assert.match(attrs.markers, /stopCard === 'arrival' \? \[\]/)
  assert.match(attrs.polygons, /stopShade \|\| mapPolygons/)
})

test('到站针和针眼只随真地图使用原生覆盖层', () => {
  // 渲染器把两种标签都画成 div，按渲染节点的编号查回原标签。
  const nodes = rows => rows.flatMap(n => [n, ...nodes(n.kids || [])])
  const tags = new Map(nodes(tpl.tree).map(n => [String(n.id), n.tag]))
  const tag = row => tags.get(row[0].split('/').pop())
  const m = { place: true, pin: {} }
  for (const mapOn of [true, false, true]) {
    const find = render(m, mapOn)
    const expected = mapOn ? 'cover-view' : 'view'
    assert.deepEqual(find('dc-pin').map(tag), [expected])
    assert.deepEqual(find('dc-eye').map(tag), [expected])
    assert.equal(find('dc-pin')[0][3][0], find('dc-eye')[0])
    for (const off of [render({ ...m, pin: null }, mapOn), render({ ...m, done: true }, mapOn),
      render({ ...m, covered: true }, mapOn), render(m, mapOn, true), render({ lead: true, pin: {} }, mapOn)]) {
      assert.equal(off('dc-pin').length + off('dc-eye').length, 0)
    }
  }
})

test('原生暗面只在深色故事地图下层，保留步行点列', () => {
  const target = { lat: 1, lng: 2 }
  const points = [0, 1, 2].map(i => ({ latitude: i, longitude: i }))
  const line = { points, width: 4 }
  for (const stopCard of ['lead', 'arrival', '']) {
    for (const tone of ['black', '2077', 'paper', 'white', '']) {
      const c = component(map, { target, stopCard, tone, stopLook: 'stardust', mapPolyline: [line] })
      c._mergeLines()
      const dark = !!stopCard && !['white', 'paper'].includes(tone)
      assert.equal(!!c.data.stopShade, dark)
      assert.deepEqual(c.data.lines[0].points, points)
      if (dark) assert.ok(c.data.lines[0].zIndex > c.data.stopShade[0].zIndex)
      c.setData({ stopCard: '' })
      assert.ok(!c.data.stopShade)
      assert.equal(line.zIndex, undefined)
      c.gone()
    }
  }
})
