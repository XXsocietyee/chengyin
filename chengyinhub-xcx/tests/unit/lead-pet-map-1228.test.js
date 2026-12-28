'use strict'
// E01–E03：带路的宠物画在站卡地图上，到站卡接管地图时一起交过去。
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

test('同屏一只宠物：地图上的露出来，角落的让开；卡没了就回来', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const p = page(); p.fix(200)
  A.equal(p.eyes.length, 1); A.equal(p.eyes[0].id, '#dc-1')
  p.eyes[0].f({ intersectionRatio: .6 }); A.equal(p.data.dice.petAway, true)
  p.fix(190); A.equal(p.eyes.length, 1)
  p.data.gpsOk = false; p._leadLay()
  A.equal(p.eyes[0].on, false); A.equal(p.data.dice.petAway, false)
  p.eyes[0].f({ intersectionRatio: .6 }); A.equal(p.data.dice.petAway, false)
})

test('地图画宠物：图好了才放标记，动作换了先留着上一张', async () => {
  let def
  global.Component = (o) => { def = o }
  global.getApp = () => ({ globalData: {} })
  const shots = [], g = new Proxy({}, { get: () => () => {}, set: () => true })
  global.wx = { getWindowInfo: () => ({}), getAppBaseInfo: () => ({}), canIUse: () => false, createOffscreenCanvas: () => ({ getContext: () => g, createImage() { const im = { width: 10, height: 10 }; Object.defineProperty(im, 'src', { set() { setImmediate(() => im.onload()) } }); return im } }),
    canvasToTempFilePath(o) { shots.push(1); o.success({ tempFilePath: 'pet' + shots.length }) } }
  const f = path.join(X, 'components/cy/free-map/index.js'); delete require.cache[f]; require(f)
  const c = Object.assign({ _icons: { target: 't', player: 'p' }, _numIcons: {}, _fit() {}, _ensureNumIcons() {} }, def.methods)
  c._fit = () => {}; c._ensureNumIcons = () => {}
  c.setData = function (o) { Object.assign(this.data, o) }
  const pet = { lat: 1, lng: 1, url: 'a', x: 0, y: 0, w: 280, h: 280, item: '', top: false }
  c.data = { stopLook: 'paper', target: null, nodes: [], player: { lat: 1, lng: 1 }, pet }
  const icon = () => (c.data.markers.find((m) => m.height === 150) || {}).iconPath, wait = () => new Promise((r) => setTimeout(r, 20))
  c._rebuild(); A.equal(icon(), undefined)
  await wait(); A.equal(icon(), 'pet1')
  c.data.pet = { ...pet, url: 'b', item: 'k' }; c._rebuild(); A.equal(icon(), 'pet1')
  await wait(); A.equal(icon(), 'pet2')
  c.data.pet = null; c._rebuild(); A.equal(icon(), undefined)
})

test('站卡把宠物交给地图，到站后点它收东西，平时点它进宠物页', () => {
  const w = fs.readFileSync(path.join(X, 'pages/play/dice-card.wxml'), 'utf8')
  A.match(w, /pet="\{\{small \? null : m\.petLook\}\}"/)
  A.match(w, /class="dc-petap"[^>]*data-pickup="\{\{m\.carrying && m\.arrived \? m\.carrying\.id : null\}\}" catchtap="\{\{m\.carrying && m\.arrived \? 'onDiceLead' : 'onDicePet'\}\}"/)
})
