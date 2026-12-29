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
    if (n.attrs?.['wx:if'] === '{{dice.map.flat}}' || n.attrs?.['data-mini'] || n.attrs?.is === 'stopCard' || n.attrs?.is === 'stopMap' || n.attrs?.['data-native']) return [n]
    const kids = branches(n.kids || [])
    return kids.length ? [{ ...n, kids }] : []
  })
}
const dial = all(layout.tree).find(n => n.attrs?.['data-mini'])
const compass = all(layout.tree).find(n => n.attrs?.bindtap === 'onNavTap')
layout.tree = branches(layout.tree)
for (const n of all(Object.values(card.tpl).flat())) {
  if (['free-map', 'map'].includes(n.tag)) n.attrs['data-native'] = '1'
}

function mount(host, on, look, id = 4) {
  const ch = 2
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
  return { p, data, dice, node, check, actions, tap, rows }
}

for (const id of [4, 6]) for (const look of ['paper', 'cyber', 'stardust', 'survival']) for (const on of [false, true]) {
  for (const host of ['lead', 'seat', 'game']) test('第' + id + '站 ' + look + ' ' + on + ' ' + host + '：正文、开题、收题都不挂地图', t => {
    const { p, data, dice, node, check, actions, tap } = mount(host, on, look, id)
    const calls = [], prev = wx.openLocation
    wx.openLocation = arg => calls.push(arg)
    t.after(() => { wx.openLocation = prev })
    check()
    const visible = actions()
    assert.deepEqual(visible.map(r => r[3][0][1] === '#' ? r[3][0][2] : r[3][0][3][0][2]),
      host === 'lead' ? ['查看位置'] : ['查看位置', '已到达'])
    assert.ok(visible.every(r => r[2]['data-nodeid'] === String(id)))
    assert.equal(visible[0][2].class, 'dc-go')
    if (host !== 'lead') assert.equal(visible[1][2].class, 'dc-go dc-action')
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

test('第六站行内与座位互换只留一对按钮，清卡后离页不用等地图', () => {
  const { p, dice, check, actions } = mount('game', true, 'paper', 6)
  const key = actions()[0][0]
  for (const see of [true, false]) {
    dice.seat = see ? { id: 6, see } : {}
    check()
    assert.deepEqual(actions().map(r => r[2]['data-nodeid']), ['6', '6'])
    assert.equal(actions()[0][0] !== key, see)
  }
  dice.cards = {}
  assert.equal(actions().length, 0)
  let exits = 0
  p._enterAway = () => { exits++; return true }
  p.goBackDetail()
  assert.equal(exits, 1)
})

test('章首滚出后能从顶栏看路线，遮挡时让开，样式未就绪仍可看掷骰平面图，离页断开观察', t => {
  t.mock.timers.enable({ apis: ['setInterval', 'setTimeout'] })
  const { p, data, dice, rows, check } = mount('lead', true, 'paper', 6)
  let observe, disconnected = 0
  p.createIntersectionObserver = () => ({
    relativeToViewport() { return this },
    observe(id, cb) { assert.equal(id, '#diceLead'); observe = cb },
    disconnect() { disconnected++ }
  })
  const tracker = require('../../../pages/play/utils/dice-lead').track(p, v => Object.assign(dice, v))
  t.after(() => { if (!disconnected) tracker.free() })
  const mini = () => rows().find(r => r[2]['data-mini'])?.[2]
  t.mock.timers.tick(100)
  assert.equal(mini(), undefined)
  const past = { boundingClientRect: { bottom: 0 }, relativeRect: { top: 1 } }
  observe(past)
  for (const [target, field] of [[data.album, 'show'], [data, 'themeBackpackOpen'], [data, 'sessionToolsOpen'], [data.playKit, 'show']]) {
    assert.equal(mini()['data-nodeid'], '6')
    target[field] = true
    t.mock.timers.tick(3000)
    assert.equal(dice.mini, null)
    assert.equal(mini(), undefined)
    check()
    target[field] = false
    t.mock.timers.tick(100)
  }
  data.fmStyleReady = false
  t.mock.timers.tick(100)
  const a = mini()
  assert.ok(a)
  p.setData = patch => { for (const k in patch) k.startsWith('dice.') ? dice[k.slice(5)] = patch[k] : data[k] = patch[k] }
  p.onDiceFeel = () => {}
  p[dial.attrs.catchtap]({ currentTarget: { dataset: { mini: a['data-mini'], nodeid: a['data-nodeid'], ch: a['data-ch'] } } })
  assert.equal(data.storyMap, true)
  assert.equal(dice.map.flat, true)
  assert.ok(rows().some(r => r[2].class === 'story-map__map'))
  check()
  tracker.free()
  data.storyMap = false
  observe(past)
  t.mock.timers.tick(100)
  assert.equal(disconnected, 1)
  assert.equal(dice.maps, false)
  assert.equal(dice.mini, null)
})
