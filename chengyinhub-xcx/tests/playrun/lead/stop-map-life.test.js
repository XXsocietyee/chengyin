'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const H = require('../../helpers/route-playthrough-page.js')
const draw = require('../story-page/film-draw.js')
H.installGlobals()
const page = H.loadPageConfig()
const layout = draw.load(draw.PLAY)
const card = draw.load(require.resolve('../../../pages/play/dice-card.wxml'))
Object.assign(layout.tpl, card.tpl)
layout.using = {}
const all = nodes => nodes.flatMap(n => [n, ...all(n.kids || [])])
const flat = rows => rows.flatMap(r => [r, ...flat(r[3] || [])])
const buttons = all(card.tpl.stopCard).filter(n => n.attrs?.class?.split(' ').includes('dc-go'))

// 透传插槽，按真正的页面条件渲染。给原生地图和包装组件打标，透明或藏在一像素里也算挂载。
function branches(nodes) {
  return nodes.flatMap(n => {
    if (['free-map', 'map'].includes(n.tag)) n.attrs['data-native'] = '1'
    if (n.attrs?.is === 'stopCard' || n.attrs?.is === 'stopMap' || n.attrs?.['data-native']) return [n]
    const kids = branches(n.kids || [])
    return kids.length ? [{ ...n, kids }] : []
  })
}
const compass = all(layout.tree).find(n => n.attrs?.bindtap === 'onNavTap')
layout.tree = branches(layout.tree)
for (const n of all(Object.values(card.tpl).flat())) {
  if (['free-map', 'map'].includes(n.tag)) n.attrs['data-native'] = '1'
}

function mount(host, on, look) {
  const id = 4, ch = 2
  const node = { nodeId: id, chapterId: ch, name: '站', lat: 1, lng: 2 }
  const dice = { on, look, maps: true, leads: {}, cards: {}, seat: host === 'seat' ? { id, see: true } : {} }
  const data = { modern: true, topicId: 1, carol: false, chapterFull: true, chapter: { id: ch },
    nodes: [node], nextNode: node, chapterParas: host === 'game' ? [{ kind: 'game', nodeId: id, i: 0 }] : [],
    paraLimit: 5, dice, fmStyleReady: true, playKit: {}, advancedPlay: {}, chapterGate: {}, quiz: {}, album: {},
    journeyCheck: {}, previewEnding: {}, casebook: {}, journeyRewards: {}, flowCompass: {} }
  const p = { ...page, data, _diceSet(v) { Object.assign(dice, v) },
    setData(v) { for (const k in v) dice[k.slice(5)] = v[k] } }
  p._leadLay()
  const rows = () => flat(draw.tree(draw.PLAY, data, () => null))
  const check = () => assert.deepEqual(rows().filter(n => n[2]['data-native']).map(n => n[2].class), [])
  const actions = () => rows().filter(n => n[2].class?.split(' ').includes('dc-go'))
  const tap = row => {
    const a = row[2], binding = buttons.find(b => b.attrs.class === a.class).attrs
    p[binding.catchtap]({ currentTarget: { dataset: { nodeid: a['data-nodeid'], ch: a['data-ch'] } } })
  }
  return { p, data, dice, node, check, actions, tap }
}

for (const look of ['paper', 'cyber', 'stardust', 'survival']) for (const on of [false, true]) {
  for (const host of ['lead', 'seat', 'game']) test(look + ' ' + on + ' ' + host + '：正文、开题、收题都不挂地图', t => {
    const { p, data, dice, node, check, actions, tap } = mount(host, on, look)
    const calls = [], prev = wx.openLocation
    wx.openLocation = arg => calls.push(arg)
    t.after(() => { wx.openLocation = prev })
    check()
    const visible = actions()
    assert.deepEqual(visible.map(r => r[3][0][1] === '#' ? r[3][0][2] : r[3][0][3][0][2]),
      host === 'lead' ? ['查看位置'] : ['查看位置', '已到达'])
    assert.equal(calls.length, 0)
    tap(visible[0])
    assert.deepEqual(calls.map(v => [v.latitude, v.longitude]), [[node.lat, node.lng]])
    for (const layer of [data.playKit, data.advancedPlay, data.quiz, data.album]) {
      layer.show = true
      check()
      layer.show = false
      check()
    }
    node.locked = true
    tap(visible[0])
    assert.equal(calls.length, 1)
    p._leadLay()
    assert.equal(dice.cards[node.nodeId], undefined)
    assert.equal(dice.leads[node.chapterId], undefined)
    check()
  })
}

test('没有雷达图片，点正文罗盘直接打开路线，不能停在空圆盘', () => {
  const { p, data, check } = mount('seat', true, 'paper')
  data.fmNodes = data.nodes
  data.dice.leads = {}
  let opens = 0
  p.openStoryMap = () => { opens++ }
  p.setData = v => Object.assign(data, v)
  p._startHeading = p._stopHeading = () => {}
  check()
  p[compass.attrs.bindtap]()
  assert.equal(opens, 1)
  assert.ok(!data.navMap)
})
