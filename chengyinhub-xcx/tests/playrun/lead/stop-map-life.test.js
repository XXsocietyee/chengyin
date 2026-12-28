'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const H = require('../../helpers/route-playthrough-page.js')
const draw = require('../story-page/film-draw.js')
const { component } = require('../story-page/mount.js')
H.installGlobals()
const page = H.loadPageConfig()
const map = require.resolve('../../../components/cy/free-map/index.js').slice(0, -3)

// 只展开通向站卡的祖先；保留页面上的循环、条件、模板入参及真 map 的代号。
const layout = draw.load(draw.PLAY)
const card = draw.load(require.resolve('../../../pages/play/dice-card.wxml'))
Object.assign(layout.tpl, card.tpl)
layout.using = {} // 透传 story-stop 的默认插槽，下面单独挂载 free-map。
function branches(nodes) {
  return nodes.flatMap(n => {
    if (n.attrs?.is === 'stopCard' && n.attrs.data.includes('host:')) return [n]
    const kids = branches(n.kids || [])
    return kids.length ? [{ ...n, kids }] : []
  })
}
layout.tree = branches(layout.tree)
const flat = rows => rows.flatMap(r => [r, ...flat(r[3] || [])])
const turn = () => new Promise(resolve => setImmediate(resolve))
const update = (c, generation) => c.onUpdated({ currentTarget: { dataset: { generation } }, detail: {} })

function mount(t, host) {
  const m = { id: 1, ch: 2, card: true, pin: {}, place: host !== 'lead', lead: host === 'lead' }
  const dice = { on: true, maps: true, leads: {}, cards: {}, seat: {} }
  const data = { modern: true, chapterFull: true, chapter: { id: 2 }, chapterParas: [], paraLimit: 5,
    dice, playKit: {}, advancedPlay: {}, chapterGate: {}, quiz: {}, album: {} }
  if (m.lead) dice.leads[2] = m
  else {
    dice.cards[1] = m
    if (host === 'seat') dice.seat = { id: 1, see: true }
    else data.chapterParas = [{ kind: 'game', nodeId: 1, i: 0 }]
  }
  const p = { ...page, data, setData(v) { Object.assign(data, v) } }
  const maps = () => flat(draw.tree(draw.PLAY, data, () => null)).filter(n => n[2].class === 'dc-map')
  assert.equal(maps().length, 1, host)
  const [key, , attrs] = maps()[0]
  assert.equal(attrs['data-host'], host)
  const dataset = { host, node: attrs['data-node'], row: attrs['data-row'] }
  const c = component(map, { stopCard: attrs['stop-card'], tone: 'black' })
  c._genIcons = async () => {}
  c.ears.stopguard = e => p[card.tpl.stopMap[0].attrs['bind:stopguard']]({ ...e, currentTarget: { dataset } })
  c.up()
  t.after(() => c.gone())
  const held = () => {
    assert.deepEqual(maps().map(n => n[0]), [key])
    assert.equal(flat(draw.tree(map, c.data, () => null)).filter(n => n[2].id === 'fmap').length, 1)
  }
  held()
  return { c, p, held, maps }
}

for (const host of ['lead', 'seat', 'game']) test('首帧开题及换位，保留原图直到本代 updated：' + host, t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { c, p, held, maps } = mount(t, host), d = p.data
  d.advancedPlay.show = true
  held()
  d.dice.maps = false
  held()
  d.advancedPlay.show = false
  d.dice.maps = true
  for (const layer of [d.playKit, d.quiz, d.album]) { layer.show = true; held(); layer.show = false }
  d.themeBackpackOpen = d.sessionToolsOpen = true
  held()
  d.dice.maps = false
  c.pageLife('hide')
  d.dice.seat = null
  d.dice.leads = d.dice.cards = {}
  d.chapterParas = []
  held()
  d.chapterFull = false
  held()
  update(c, 1)
  update(c, undefined)
  c.onStyleReady({ currentTarget: { dataset: { generation: 0 } }, detail: { ability: 'layer-style', errCode: 0 } })
  held()
  update(c, 0)
  assert.equal(maps().length, 0)
})

test('座位接手时不重复挂地图，旧图放行后再切', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { c, p, held, maps } = mount(t, 'game')
  p.data.dice.seat = { id: 1, see: true }
  held()
  update(c, 0)
  assert.deepEqual(maps().map(r => r[2]['data-host']), ['seat'])
})

test('离开只等实际挂载后三秒，重复点只退一次', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  t.mock.timers.tick(4000)
  const { p, held, maps } = mount(t, 'seat')
  let exits = 0
  p._enterAway = () => { exits++; return true }
  p.goBackDetail(); p.goBackDetail()
  t.mock.timers.tick(2999)
  held()
  assert.equal(exits, 0)
  t.mock.timers.tick(1)
  assert.equal(exits, 1)
  assert.equal(maps().length, 0)
})

test('只装最后的样式，新代写入后重新计时，旧回调不能放行', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { c, p, held } = mount(t, 'lead')
  const first = p.data.mapStay.lead.token
  c.setData({ tone: '2077', layerStyle: 4 })
  c.setData({ tone: 'paper', layerStyle: 3 })
  held()
  assert.equal(c.data.stopStyle.tone, 'black')
  const layer = () => flat(draw.tree(map, c.data, () => null)).find(n => n[2].id === 'fmap')[2]['layer-style']
  assert.equal(layer(), '1')
  update(c, 0)
  c.setData({ tone: 'white', layerStyle: 2 })
  t.mock.timers.tick(4000)
  await turn()
  assert.deepEqual(c.data.mapInstances, [{ generation: 1 }])
  assert.equal(c.data.stopStyle.tone, 'white')
  assert.equal(layer(), '2')
  const second = p.data.mapStay.lead.token
  assert.notEqual(second, first)
  await turn()
  p.onStopGuard({ detail: { token: first, hold: false }, currentTarget: { dataset: { host: 'lead' } } })
  update(c, 0)
  t.mock.timers.tick(2999)
  assert.equal(p.data.mapStay.lead.token, second)
  t.mock.timers.tick(1)
  assert.equal(p.data.mapStay, null)
})

test('系统卸载后不重建、不再通知页面', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  for (const rebuilding of [true, false]) {
    const { c } = mount(t, 'seat')
    c.setData({ tone: '2077' })
    if (rebuilding) update(c, 0)
    c.gone()
    const count = c.sent.length
    t.mock.timers.tick(5000)
    await turn()
    update(c, 0)
    assert.equal(c.sent.length, count)
    assert.equal(c._stopToken, 0)
  }
})
