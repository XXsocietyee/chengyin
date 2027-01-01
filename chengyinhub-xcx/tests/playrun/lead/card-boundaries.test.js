'use strict'
const test = require('node:test'), assert = require('node:assert/strict')
const path = require('node:path'), fs = require('node:fs')
const H = require('../../helpers/route-playthrough-page.js')
const lead = require('../../../pages/play/utils/dice-lead.js')
const { component } = require('../story-page/mount.js')
const draw = require('../story-page/film-draw.js')
const base = path.resolve(__dirname, '../../../pages/play')
const file = path.join(base, 'dice-card.wxml'), tpl = draw.load(file)
tpl.tree = tpl.tpl.stopCard
const show = (m, past = false) => draw.tree(file, { m, past, look: 'paper', mapOn: true }, () => null)
const all = rows => rows.flatMap(n => [n, ...all(n[3] || [])])
const byClass = (rows, name) => all(rows).find(n => (n[2].class || '').split(' ').includes(name))
const block = { type: 'node', nodeId: 7 }
const node = { chapterId: 3, nodeId: 7, vm: 0, name: '样例', lat: 0, lng: 0 }
function story(n, b) {
  H.installGlobals()
  const page = H.loadPageConfig()
  return { ...page, data: { ...page.data, carol: false, isMock: false, isPreview: false, navMap: false, dice: { on: true, seat: { id: 7, see: true } }, chapterFull: true,
    chapter: { id: 3, blocks: [b] }, nextNode: n, nodes: [n], chapterParas: [{ kind: 'text' }] },
    _diceSet(v) { Object.assign(this.data.dice, v) } }
}

test('拼字只画公开空位，字片不依赖空位；分类保持原样', () => {
  const n = { ...node }, p = story(n, { ...block, locationRequired: false })
  for (const count of [1, 4, 7, 8, 40, 41, 0, -1, 1.2, '3', true, null, undefined]) {
    n.advancedConfig = { hangman: { enabled: true, blankCount: count } }
    const m = lead.cards(p)[7], holes = byClass(show(m), 'dc-holes')
    assert.equal(holes ? holes[3].length : 0, [1, 4, 7, 8, 40].includes(count) ? count : 0)
    assert.deepEqual(m.bits, Array.from(n.name).sort())
  }
  const qa = { enabled: true, mode: 'TYPE', blankCount: 2 }
  Object.defineProperty(qa, 'answerLength', { get() { throw Error('不应读取') } })
  n.advancedConfig = { qa }
  const m = lead.cards(p)[7]
  assert.equal(m.type, 'spell')
  assert.ok(!byClass(show(m), 'dc-holes'))
  n.advancedConfig = { classify: { enabled: true } }
  assert.equal(byClass(show(lead.cards(p)[7]), 'dc-holes')[3].length, 3)
})

test('缺坐标不跨站，保留地址、总览和到站校验，只有显式随处才展示题面', () => {
  const n = { ...node, address: '样例地址' }, p = story(n, block), d = p.data
  d.nodes.push({ ...n, nodeId: 8, lat: 1, lng: 2 }, { ...n, nodeId: 9, chapterId: 4, lat: 2, lng: 3 })
  p._leadLay()
  const l = d.dice.leads[3], m = d.dice.cards[7]
  assert.equal(l, undefined, '无图无坐标时不铺重复的章首卡')
  assert.equal(byClass(show(m), 'dc-title')[3][0][2], n.name)
  assert.equal(byClass(show(m), 'dc-sub')[3][0][2], n.address)
  assert.equal(m.addr, n.address)
  assert.equal(m.place, true)
  assert.deepEqual(m.bits, [])
  assert.equal(byClass(show(m), 'dc-action')[3][0][2], '已到达')
  n.addressHidden = true
  p._leadLay()
  assert.equal(d.dice.leads[3], undefined)
  assert.equal(d.dice.cards[7].addr, '')
  assert.ok(d.dice.cards[7].place)
  d.nodes = [n]
  const header = fs.readFileSync(path.join(base, 'index.wxml'), 'utf8').split('\n').find(s => s.includes('dc-mini'))
  const [, expr, action] = header.match(/<block wx:else><view wx:if="{{([^"]+)}}" class="fx-story__compass [^>]*bindtap="(\w+)"/)
  assert.ok(new Function('d', 'with(d){return ' + expr + '}')(d))
  let opened = 0
  p.openStoryMap = () => { opened++ }
  p.setData = patch => Object.assign(d, patch)
  p[action]()
  assert.equal(opened, 1)
  for (const vm of [0, 4, 5]) {
    n.vm = vm
    d.chapter.blocks = [{ ...block, locationRequired: false }]
    assert.equal(lead.cards(p)[7].place, !p._isStoryGame(n))
  }
})

test('卡片插槽的宿主事件传原节点，单点使用原坐标，拒绝过期和跨章回调', t => {
  const p = story({ ...node, lat: 1, lng: 2 }, block), d = p.data
  const calls = [], seen = [], eyes = []
  wx.openLocation = o => calls.push(o)
  p.createIntersectionObserver = () => ({ relativeToViewport() { return this }, observe(k, f) { eyes.push(f) }, disconnect() {} })
  d.gpsOk = d.fmStyleReady = true
  d.chapter.routeGeometry = [[1, 2], [3, 4]]
  const fix = { latitude: 1.001, longitude: 2, accuracy: 12, capturedAt: Date.now() }
  p._loc = fix
  // 保留有效步行数据，但卡片绝不把它交给原生地图。
  const line = { points: [1.001, 1.0005, 1].map(latitude => ({ latitude, longitude: 2 })) }
  d.storyLeg = { on: true, toId: 7, polyline: [line] }
  p._next = lead.track(p, x => p._diceSet(x))
  t.after(() => p._next.free())
  p._leadLay()
  const l = d.dice.leads[3], m = d.dice.cards[7]
  assert.equal(l.result, '走过去 2 分钟')
  assert.deepEqual(m.pin, { nodeId: 7, lat: 1, lng: 2, state: 'target' })
  assert.equal(tpl.tpl.stopMap, undefined)
  assert.equal(byClass(show(m), 'dc-map'), undefined)
  assert.equal(byClass(show(l), 'dc-map'), undefined)
  assert.deepEqual(l.player, { lat: fix.latitude, lng: fix.longitude })
  assert.deepEqual(l.path, [line])
  for (const x of [{ ...fix, capturedAt: Date.now() - 46000 }, { ...fix, capturedAt: Date.now() + 60000 },
    { ...fix, accuracy: 999 }, { ...fix, latitude: undefined, lat: 1.001 }, { ...fix, capturedAt: 0 }]) {
    assert.equal(lead.minutes(d, d.nodes[0], x), 0)
  }
  assert.equal(lead.minutes({ ...d, gpsOk: false }, d.nodes[0], fix), 0)
  p._loc = { ...fix, capturedAt: Date.now() - 46000 }
  p._next.track()
  assert.equal(d.dice.leads[3].result, '')
  p._loc = fix
  p._leadLay()
  p._playLocationDeclined = true
  p._next.track()
  assert.equal(d.dice.leads[3].result, '')
  const host = tpl.tree[0], source = path.join(base, '../playrun/components/story-stop/index')
  assert.equal(host.tag, 'story-stop')
  assert.equal(host.attrs.data, '{{m}}')
  const c = component(source, { data: m, show: true })
  c.up(); t.after(() => c.gone())
  assert.equal(draw.load(source).tree[0].kids[0].tag, 'slot')
  assert.ok(byClass(draw.tree(source, c.data, () => null), 'stop-anchor'))
  const views = nodes => nodes.flatMap(n => [n, ...views(n.kids || [])])
  function tap(name, model) {
    const attrs = views(host.kids).find(n => n.attrs && n.attrs.catchtap === name).attrs
    assert.equal(attrs['data-nodeid'], '{{m.id}}')
    assert.equal(attrs['data-ch'], '{{m.ch}}')
    p[attrs.catchtap]({ currentTarget: { dataset: { nodeid: model.id, ch: model.ch } } })
  }
  p.goStop = id => seen.push(id)
  tap('onSeatGo', m)
  tap('onDiceLead', l)
  assert.deepEqual(seen, [7])
  assert.deepEqual(calls.map(o => [o.latitude, o.longitude]), [[1, 2]])
  const above = { boundingClientRect: { bottom: -1 }, relativeRect: { top: 0 } }
  eyes[0](above)
  assert.equal(d.dice.mini.id, 7)
  d.chapter = { id: 4 }
  p._leadLay()
  eyes[0](above)
  tap('onSeatGo', m); tap('onDiceLead', l)
  p.diegetic = () => assert.fail('旧回调')
  calls[0].fail()
  assert.equal(d.dice.mini, null)
  assert.equal(calls.length, 1)
  assert.deepEqual(seen, [7])
})

test('站卡按显示标题排版，22 字仍两行，30 字和超长地名都给三行', () => {
  const name = '北苏州路外白渡桥北侧沿河步道与第一处石阶交会处往东约三十米处'
  assert.equal(name.length, 30)
  for (const title of [name.slice(0, 22), name, name.repeat(2)]) {
    const n = { ...node, name: '短站名', address: title, lat: 31, lng: 121 }
    const p = story(n, block), { dice } = p.data
    p._leadLay()
    for (const m of [dice.leads[3], dice.cards[7], { ...dice.cards[7], picture: { narrow: true } }]) {
      const rows = show(m)
      const text = byClass(rows, 'dc-title')
      assert.equal(text[3][0][2], title)
      assert.equal(+text[2]['max-lines'], title.length > 22 ? 3 : 2)
      assert.equal(!!byClass(rows, 'dc-long'), title.length > 22)
      assert.equal(text[2].overflow, 'ellipsis')
    }
    n.name = title
    n.lat = n.lng = 0
    p._leadLay()
    assert.equal(!!byClass(show(dice.cards[7]), 'dc-long'), title.length > 22)
  }
})
