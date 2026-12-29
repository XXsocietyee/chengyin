'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const lead = require('../../pages/play/utils/dice-lead.js')
const entry = require('../../pages/play/utils/dice-question-entry.js')
const seat = require('../../pages/play/utils/dice-seat.js')
const clearance = require('../../pages/playrun/components/run-pet/clearance.js')
const spoken = require('../../pages/playrun/components/run-pet/spoken.js')
const sticker = require('../../subpackagePass/run-passport/sticker-seat.js')
const { track } = require('../../subpackagePass/run-passport/city-stop.js')
const draw = require('../playrun/story-page/film-draw.js')
const card = require.resolve('../../pages/play/dice-card.wxml')
const ending = require.resolve('../../pages/playrun/components/story-ending/index.wxml')
draw.load(card).tree = draw.load(card).tpl.stopCard
const flat = rows => rows.flatMap(r => [r, ...flat(r[3] || [])])
function render(file, data) {
  const rows = flat(draw.tree(file, data, () => null))
  return name => rows.filter(r => (r[2].class || '').split(' ').includes(name))
}

test('角落连同气泡避开可见选项，空间不够才暂藏，滚走复原', () => {
  const rect = top => ({ top, bottom: top + 44, left: 0, right: 320, width: 320, height: 44 })
  const state = Object.freeze({ tucked: false, line: true, bubbleHigh: 204 })
  const move = (rows, scale) => clearance(rows, 320, 680, 64, state, scale)
  assert.equal(move([[rect(480)]]), 'transform:translateY(-210px)')
  assert.equal(move([[], [rect(290), rect(620)]]), 'visibility:hidden;pointer-events:none')
  assert.equal(move([[], [rect(400), rect(620)]], .62), 'transform:translateY(-468px)')
  assert.equal(move([[rect(-60), rect(720)]]), '')
})

for (const on of [false, true]) test('当前站不挂地图，选项接手时收空位，保留完成卡 ' + on, () => {
  const node = i => ({ nodeId: i, chapterId: i, name: String(i), lat: i, lng: i, done: i === 1 })
  const prior = node(1), next = node(2), dice = { on, seat: { id: 2, see: true, h: 100 } }
  const data = { dice, modern: true, chapterFull: true, topicId: 1, carol: false, chapter: { id: 2 },
    chapterPrior: [{ id: 1, items: [{ kind: 'stopdone', nodeId: 1 }] }], chapterParas: [{ kind: 'game', nodeId: 2 }],
    nodes: [prior, next], nextNode: next, gpsOk: true }
  const page = { ...lead.methods, data, _diceSet(v) { Object.assign(dice, v) },
    setData(v) { for (const k in v) dice[k.slice(5)] = v[k] },
    _loc: { latitude: next.lat, longitude: next.lng + .001, accuracy: 10, capturedAt: Date.now() } }
  page._leadLay()
  const maps = () => [...Object.values(dice.leads), ...Object.values(dice.cards)]
    .flatMap(m => render(card, { m, mapOn: true })('dc-map')).length
  assert.equal(maps(), 0)
  assert.equal(dice.cards[2].goMap, true)
  assert.equal(render(card, { m: dice.cards[2], mapOn: true })('dc-go').length, 2)
  assert.equal(dice.cards[1].done, true)
  assert.equal(dice.cards[1].review, false)
  assert.equal(dice.cards[1].player, undefined)
  assert.equal(dice.leads[1], undefined)
  assert.match(dice.cards[2].result, /分钟/)
  page._playLocationDeclined = true
  page._leadLay()
  assert.equal(dice.cards[2].result, '')
  assert.equal(dice.leads[2].player, undefined)
  data.advancedPlay = { show: true, node: next }
  data.playKit = { told: { node: 2 } }
  entry.panel(page)
  assert.equal(dice.seat, null)
  assert.equal(dice.cards[2], undefined)
  assert.equal(maps(), 0)
  assert.equal(next.done, false)
  data.playKit = {}
  page._leadLay({ id: 2, see: true })
  assert.equal(maps(), 0)
  assert.equal(dice.cards[2].goMap, true)
  data.carol = true
  assert.equal(lead.active(data), false)
})

test('纪念只带走正文，起笔前不露取走按钮', () => {
  const view = (go, flight) => render(ending, { on: true, last: { body: '', paras: [] }, at: 'last', go, flight })
  assert.equal(view(false, '')('se__take').length, 0)
  assert.equal(view(true, '')('se__take').length, 1)
  const flight = 'transform:scale(.002)'
  const end = view(true, flight)
  assert.equal(end('se__take').length, 0)
  assert.equal(end('se__body')[0][2].style, flight)
  assert.notEqual(end('se')[0][2].style, flight)
})

test('印七站时让开站名，照片页保留贴纸原尺寸', () => {
  const im = { width: 100, height: 119 }
  for (const W of [280, 320, 390, 430]) {
    assert.equal(sticker(W, im, false).w, 97)
    const q = sticker(W, im, true)
    assert.ok(q.y + q.h / 2 + q.w * .06 < -.25 * W)
    const H = W / 1.63
    const L = track(Array.from({ length: 7 }, (_, i) => String(i).repeat(5)),
      { x: .035 * W, y: -.93 * H, w: .93 * W, h: .88 * H }, W)
    const a = sticker(W, im, true, L)
    const pad = a.h / 2 + a.w * .06
    assert.ok(a.y + pad <= 0 && a.y - pad >= -H)
    for (const n of L.nodes) assert.ok(Math.abs(n.x - a.x) > a.w / 2 + a.h * .06 + L.f * 2.5 ||
      a.y + pad < n.y || a.y - pad > n.y + .028 * W + L.f * 1.2)
  }
})

test('徽章再来重新计时，关闭只解锁，离页不回写', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const data = { dice: { on: true } }, page = { data, setData(v) { Object.assign(data, v) } }
  const hold = () => seat.methods._holdBadgeNext.call(page)
  hold()
  t.mock.timers.tick(2000)
  hold()
  t.mock.timers.tick(2199)
  assert.equal(data.badgeNextHeld, true)
  t.mock.timers.tick(1)
  assert.equal(data.badgeNextHeld, false)
  hold()
  page._playDisposed = true
  t.mock.timers.tick(2200)
  assert.equal(data.badgeNextHeld, true)
})

test('只去气泡末尾的中文句号', () => {
  assert.equal(spoken('1。2！。 '), '1。2！ ')
  for (const s of ['？', '！', '……', '.', '。～']) assert.equal(spoken(s), s)
})
