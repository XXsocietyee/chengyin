'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const H = require('../../helpers/route-playthrough-page.js')
const draw = require('../story-page/film-draw.js')
const { component } = require('../story-page/mount.js')
H.installGlobals()
const page = H.loadPageConfig()
const lead = require('../../../pages/play/utils/dice-lead.js')
const map = require.resolve('../../../components/cy/free-map/index.js').slice(0, -3)

// 只展开通向站卡的祖先；保留页面上的循环、条件、模板入参及真 map 的代号。
const layout = draw.load(draw.PLAY)
const card = draw.load(require.resolve('../../../pages/play/dice-card.wxml'))
Object.assign(layout.tpl, card.tpl)
layout.using = {} // 透传 story-stop 的默认插槽，下面单独挂载 free-map。
function branches(nodes) {
  return nodes.flatMap(n => {
    if (n.attrs?.is === 'stopCard' && /mapOn:[^,]*dice\.maps/.test(n.attrs.data)) return [n]
    const kids = branches(n.kids || [])
    return kids.length ? [{ ...n, kids }] : []
  })
}
layout.tree = branches(layout.tree)
const flat = rows => rows.flatMap(r => [r, ...flat(r[3] || [])])
const turn = () => new Promise(resolve => setImmediate(resolve))
const update = (c, generation) => c.onUpdated({ currentTarget: { dataset: { generation } }, detail: {} })

function mount(t, host, id = 4) {
  const m = { id, ch: 2, card: true, pin: {}, place: host !== 'lead', lead: host === 'lead' }
  const dice = { on: true, maps: true, leads: {}, cards: {}, seat: {} }
  const chapterParas = Array.from({ length: id - 1 }, (_, i) => ({ kind: 'stopdone', nodeId: i + 1, i }))
  const data = { modern: true, chapterFull: true, chapter: { id: 2 }, chapterParas, paraLimit: id,
    dice, fmStyleReady: true, mapBusy: page.data.mapBusy, playKit: {}, advancedPlay: {}, chapterGate: {}, quiz: {}, album: {} }
  assert.equal(data.mapBusy, false)
  if (m.lead) dice.leads[2] = m
  else {
    dice.cards[id] = m
    chapterParas.push({ kind: 'game', nodeId: id, i: id - 1 })
    if (host === 'seat') dice.seat = { id, see: true }
  }
  const p = { ...page, data, setData(v) { Object.assign(data, v) } }
  const rows = () => flat(draw.tree(draw.PLAY, data, () => null))
  const maps = () => rows().filter(n => n[2].class === 'dc-map')
  const checkCard = () => {
    const buttons = rows().filter(n => (n[2].class || '').split(' ').includes('dc-go'))
    assert.deepEqual(buttons.map(n => n[2]['data-nodeid']), [String(id)])
    assert.equal(buttons[0][2].class.includes('dc-action'), !m.lead)
  }
  checkCard()
  assert.equal(maps().length, 1, host)
  const [key, , attrs] = maps()[0]
  const c = component(map, { stopCard: attrs['stop-card'], tone: 'black' })
  c._genIcons = async () => {}
  c.ears.stopguard = e => p[card.tpl.stopMap[0].attrs['bind:stopguard']](e)
  c.up()
  t.after(() => { if (c.live) c.gone() })
  const held = () => {
    assert.equal(data.mapBusy, true)
    assert.deepEqual(maps().map(n => n[0]), [key])
    assert.equal(flat(draw.tree(map, c.data, () => null)).filter(n => n[2].id === 'fmap').length, 1)
  }
  held()
  return { c, p, held, maps, checkCard }
}

function track(t, p) {
  const tracker = lead.track(p, patch => Object.assign(p.data.dice, patch))
  t.after(() => tracker.free())
  return tracker
}

for (const id of [4, 6]) for (const host of ['lead', 'seat', 'game']) {
  test('第' + id + '站 ' + host + '：开题立即覆盖，载完了也不撤图，收题还是那一张', t => {
    t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] })
    const { c, p, held, maps, checkCard } = mount(t, host, id), d = p.data
    track(t, p)
    d.advancedPlay.show = true
    held()
    t.mock.timers.tick(100)
    held()
    d.advancedPlay.show = false
    for (const layer of [d.playKit, d.quiz]) { layer.show = true; t.mock.timers.tick(100); held(); layer.show = false }
    d.themeBackpackOpen = d.sessionToolsOpen = true
    t.mock.timers.tick(100)
    c.pageLife('hide')
    held()
    d.themeBackpackOpen = d.sessionToolsOpen = false
    d.advancedPlay.show = true
    update(c, 1)
    update(c, undefined)
    c.onStyleReady({ currentTarget: { dataset: { generation: 0 } }, detail: { ability: 'layer-style', errCode: 0 } })
    held()
    update(c, 0)
    held()
    t.mock.timers.tick(5000)
    held()
    checkCard()
    d.advancedPlay.show = false
    t.mock.timers.tick(100)
    held()
    checkCard()
    c.gone()
    assert.equal(d.mapBusy, false)
  })
}

test('保留已开大图不保留迷你图，不重开已关的图，释放跟踪仍立即清空', t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] })
  const { p, held, maps } = mount(t, 'lead'), d = p.data
  let observe
  d.nextNode = { nodeId: 4 }
  p.createIntersectionObserver = () => ({ relativeToViewport() { return this }, observe(_, cb) { observe = cb }, disconnect() {} })
  const tracker = track(t, p)
  t.mock.timers.tick(100)
  observe({ boundingClientRect: { bottom: 0 }, relativeRect: { top: 1 } })
  assert.equal(d.dice.mini.id, 4)
  d.album.show = true
  t.mock.timers.tick(100)
  held()
  assert.equal(d.dice.mini, null)
  d.dice.maps = false
  t.mock.timers.tick(100)
  assert.equal(maps().length, 0)
  d.dice.maps = true
  tracker.free()
  assert.equal(d.dice.maps, false)
})

test('行内和座位按原条件切换，停图不保留旧卡', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { c, p, maps, checkCard } = mount(t, 'game')
  const key = maps()[0][0]
  p.data.dice.seat = { id: 4, see: true }
  checkCard()
  assert.equal(maps().length, 1)
  assert.notEqual(maps()[0][0], key)
  p.data.dice.maps = false
  assert.equal(maps().length, 0)
  c.gone()
  assert.equal(p.data.mapBusy, false)
  checkCard()
  p.data.dice.cards = {}
  assert.equal(maps().length, 0)
})

test('盖多久都不撤图，离页不等待', t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] })
  t.mock.timers.tick(4000)
  const { p, held, maps } = mount(t, 'seat')
  track(t, p)
  p.data.playKit.show = true
  t.mock.timers.tick(2999)
  held()
  t.mock.timers.tick(1)
  held()
  assert.equal(maps().length, 1)
  const other = mount(t, 'game')
  let exits = 0
  other.p._enterAway = () => { exits++; return true }
  other.p.goBackDetail()
  assert.equal(exits, 1)
})

test('只装最后的样式，新代写入后重新计时，旧回调不能放行', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { c, p, held } = mount(t, 'lead')
  const first = c._stopToken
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
  const second = c._stopToken
  assert.notEqual(second, first)
  await turn()
  c._stopRelease(first)
  update(c, 0)
  t.mock.timers.tick(2999)
  assert.equal(c._stopToken, second)
  assert.equal(p.data.mapBusy, true)
  t.mock.timers.tick(1)
  assert.equal(c._stopToken, 0)
  assert.equal(p.data.mapBusy, true)
  c.gone()
  assert.equal(p.data.mapBusy, false)
})

test('旧卡后走也不带走新卡的图', () => {
  const p = { ...page, data: { mapBusy: false }, setData(v) { Object.assign(this.data, v) } }
  const say = (token, hold) => p.onStopGuard({ detail: { token, hold } })
  say(1, true); say(2, true); say(1, false)
  assert.equal(p.data.mapBusy, true)
  say(2, false)
  assert.equal(p.data.mapBusy, false)
})

test('系统卸载后不重建、不再通知页面', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  for (const rebuilding of [true, false]) {
    const { c, p } = mount(t, 'seat')
    c.setData({ tone: '2077' })
    if (rebuilding) update(c, 0)
    const before = c.sent.length
    c.gone()
    assert.equal(c.sent.length, before + 1)
    assert.equal(c.sent.at(-1)[1].hold, false)
    assert.equal(p.data.mapBusy, false)
    const count = c.sent.length
    t.mock.timers.tick(5000)
    await turn()
    update(c, 0)
    assert.equal(c.sent.length, count)
    assert.equal(c._stopToken, 0)
  }
})
