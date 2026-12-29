'use strict'
// E01–E03：带路的宠物画在站卡上，到站卡接替章首卡时一起交过去。
const test = require('node:test'), A = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const X = path.join(__dirname, '../..'), L = require('../../pages/play/utils/dice-lead.js'), U = require('../../pages/play/utils/dice-upgrades.js')
const art = require('../../pages/playrun/skins/assets-manifest.js')

function page() {
  const node = { nodeId: 1, chapterId: 1, name: '站', address: '路', lat: 31.2, lng: 121.4, done: false, roadPickup: { id: 'k', name: '铜钥匙', img: 'k.webp' } }
  const eyes = []
  const p = Object.assign({
    eyes, node,
    data: { modern: true, chapterFull: true, gpsOk: true, topicId: 1, routeSessionId: 1, chapter: { id: 1 }, nodes: [node], nextNode: { nodeId: 1 }, chapterParas: [{ kind: 'game', nodeId: 1 }], themeBag: { items: [], counts: {} },
      dice: { on: true, look: 'paper', who: 'peng', scene: 'story' } },
    setData(o) { for (const [k, v] of Object.entries(o)) { const a = k.split('.'), f = a.pop(); a.reduce((x, i) => x[i], this.data)[f] = v } },
    _diceKit: { petKit: { art, pets: { idOf: (x) => x } } },
    _diceSet(o) { Object.assign(this.data.dice, o) },
    _diceLeadProgress: U.leadProgress, _st: {},
    _diceRoadPickup(e) { return (this._st = U.roadPickupState(this._st, e)) },
    createIntersectionObserver() { const e = { on: true, disconnect() { this.on = false }, relativeToViewport() { return this }, observe(id, f) { this.id = id; this.f = f } }; eyes.push(e); return e },
  }, L.methods)
  p.fix = (m) => { p._loc = { latitude: node.lat + m / 111195, longitude: node.lng, accuracy: 5, capturedAt: Date.now() }; p._leadLay(); return p.data.dice.cards[1] }
  return p
}

test('到站卡拿到定位、宠物和米数；离站 20 米内算到了，叼着的东西到站才收', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  global.wx = { vibrateShort() {} }
  const p = page(), far = p.fix(200)
  A.equal(far.goMap, true)
  A.ok(far.player && far.petLook)
  A.match(far.result, /走过去/)
  A.match(far.petLook.url, /peng\/idle@small/)
  const mid = p.fix(80)
  A.equal(mid.result, '还有 80 米')
  A.match(mid.petLook.url, /sniff/)
  A.equal(mid.petLook.item, 'k.webp')
  A.equal(mid.petLook.top, false)
  const end = p.fix(12)
  A.equal(end.result, '到了')
  A.equal(end.arrived, true)
  A.match(end.petLook.url, /cheer/)
  A.equal(end.petLook.top, true)
  p._leadAct({ currentTarget: { dataset: { nodeid: 1, ch: 1, pickup: 'k' } } })
  A.equal(p.data.themeBag.items.length, 1)
  A.equal(p.data.dice.cards[1].petLook.item, '')
  p.data.gpsOk = false; p._leadLay()
  A.equal(p.data.dice.cards[1].player, undefined)
  A.equal(p.data.dice.cards[1].petLook, undefined)
})

test('同屏一只宠物：站卡上的露出来，角落的让开；卡没了就回来', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const p = page(); p.fix(200)
  A.equal(p.eyes.length, 1); A.equal(p.eyes[0].id, '#dc-1')
  p.eyes[0].f({ intersectionRatio: .6 }); A.equal(p.data.dice.petAway, true)
  p.fix(190); A.equal(p.eyes.length, 1)
  p.data.gpsOk = false; p._leadLay()
  A.equal(p.eyes[0].on, false); A.equal(p.data.dice.petAway, false)
  p.eyes[0].f({ intersectionRatio: .6 }); A.equal(p.data.dice.petAway, false)
})

test('没有活地图也能看见宠物和叼着的物品，动作更新不留在旧站', () => {
  const draw = require('../playrun/story-page/film-draw.js')
  const card = path.join(X, 'pages/play/dice-card.wxml')
  draw.load(card).tree = draw.load(card).tpl.stopCard
  const flat = rows => rows.flatMap(r => [r, ...flat(r[3] || [])])
  const p = page()
  const images = m => flat(draw.tree(card, { m }, () => null)).filter(n => n[1] === 'img').map(n => n[2].src)
  A.ok(images(p.fix(200)).some(s => s.includes('/idle@small')))
  const sniff = images(p.fix(80))
  A.ok(sniff.some(s => s.includes('/sniff@small')))
  A.ok(sniff.includes('k.webp'))
  p.data.gpsOk = false
  p._leadLay()
  A.deepEqual(images(p.data.dice.cards[1]), [])
})

test('站卡直接画宠物，到站后点它收东西，平时点它进宠物页', () => {
  const w = fs.readFileSync(path.join(X, 'pages/play/dice-card.wxml'), 'utf8')
  A.match(w, /src="\{\{m\.petLook\.url\}\}"/)
  A.match(w, /class="dc-petap"[^>]*data-pickup="\{\{m\.carrying && m\.arrived \? m\.carrying\.id : null\}\}" catchtap="\{\{m\.carrying && m\.arrived \? 'onDiceLead' : 'onDicePet'\}\}"/)
})
