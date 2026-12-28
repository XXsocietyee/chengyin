'use strict'
// 业主 12-26：每章一开头就有一张卡写着去哪，边走边读。
// 2026-12-27：对齐 handover-02 重构后的 dice-lead.js（移除 _leadPaint 与 k/hold/room/map/nav 旧字段，改为 result/pin/stopCard）。
const test = require('node:test'), A = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const X = path.join(__dirname, '../../..'), L = require(path.join(X, 'pages/play/utils/dice-lead.js'))
const N = (nodeId, chapterId, more) => Object.assign({ nodeId, chapterId, name: '站' + nodeId, address: '路' + nodeId, lat: 31.2 + nodeId / 500, lng: 121.4, done: false }, more)
function page(nodes, more) {
  const p = Object.assign({ data: { dice: { on: true, look: 'paper', pal: 'default' }, chapter: { id: 1 }, nodes, gpsOk: false }, sets: 0, _loc: null, opened: 0, openStoryMap() { this.opened += 1 } }, L.methods, more)
  p._diceSet = function (o) { const d = this.data.dice; if (Object.keys(o).some((k) => JSON.stringify(d[k]) !== JSON.stringify(o[k]))) this.sets += 1; Object.assign(d, o) }
  return p
}
test('挑这一章第一个要走过去的站：在家那一站、做完的、锁着的、别章的都不算', () => {
  const nodes = [N(1, 1, { lat: null, lng: null }), N(2, 1, { locked: true }), N(3, 1), N(4, 2)]
  A.equal(L.pick(page(nodes).data).nodeId, 3)
  A.equal(L.pick({ ...page(nodes).data, chapter: { id: 1, ending: true } }), null)
  A.equal(L.pick({ ...page(nodes).data, isPreview: true }), null)
})
test('一章一张，前章卡片从 chapterPrior 保留；当前章只展示未完成的领路站', () => {
  const nodes = [N(1, 1), N(2, 1), N(3, 2)], p = page(nodes)
  p._leadLay()
  A.equal(p.data.dice.leads[1].id, 1)
  A.equal(p.data.dice.leads[1].name, '站1')
  A.equal(p.data.dice.leads[1].addr, '路1')
  nodes[0].done = true
  p._leadLay()
  // 2026-12-27：handover-02 当前章 pick 只挑未完成站，前章卡片由 chapterPrior 承接。
  A.equal(p.data.dice.leads[1].id, 2)
  nodes[1].done = true
  p.data.chapter = { id: 2 }
  p.data.chapterPrior = [{ id: 1, fold: false, items: [] }]
  p._leadLay()
  A.deepEqual(Object.keys(p.data.dice.leads), ['1', '2'])
  A.equal(p.data.dice.leads[1].id, 2)
  A.equal(p.data.dice.leads[2].name, '站3')
  const n = p.sets; p._leadLay(); p._leadLay(); A.equal(p.sets, n, '没变就不写')
})
test('几分钟：有新鲜且高精度定位按人算，否则不写；没解出来的地址不写', () => {
  const nodes = [N(1, 1, { done: true }), N(2, 1, { addressHidden: true })], p = page(nodes)
  // 2026-12-27：handover-02 移除按上一站估算，且定位需满足 capturedAt/accuracy 校验。
  p._leadLay(); A.equal(p.data.dice.leads[1].result, ''); A.equal(p.data.dice.leads[1].addr, '')
  p.data.gpsOk = true; p._loc = { latitude: nodes[1].lat, longitude: 121.401, accuracy: 10, capturedAt: Date.now() }
  p._leadLay(); A.equal(p.data.dice.leads[1].result, '走过去 2 分钟')
  const q = page([N(5, 1)]); q._leadLay(); A.equal(q.data.dice.leads[1].result, '')
})
test('章首只带有效定位和匹配的步行折线，过期后清空', () => {
  const n = N(1, 1), p = page([n])
  const pt = longitude => ({ latitude: n.lat, longitude })
  p.data.gpsOk = true
  p._loc = { ...pt(121.401), accuracy: 10, capturedAt: Date.now() }
  const line = { points: [pt(121.401), pt(121.4)] }
  p.data.storyLeg = { on: true, toId: 1, polyline: [line] }
  const lead = () => { p._leadLay(); return p.data.dice.leads[1] }
  A.deepEqual(lead().player, { lat: n.lat, lng: 121.401 })
  A.equal(lead().path, undefined)
  line.points.splice(1, 0, pt(121.4005))
  A.deepEqual(lead().path, [line])
  p.data.storyLeg.toId = 2
  A.equal(lead().path, undefined)
  p.data.storyLeg.toId = 1
  p._loc.capturedAt = 1
  A.equal(lead().player, undefined)
  A.equal(lead().path, undefined)
})
test('没开掷骰、只读回看都不放', () => {
  const p = page([N(1, 1)]); p.data.dice.on = false; p._leadLay(); A.equal(p.data.dice.leads, undefined)
  const q = page([N(1, 1)]); q._chapterReadCursor = { }; q._leadLay(); A.equal(q.data.dice.leads, undefined)
})
test('去这里开微信地图的那一站，看小地图开整条路线', () => {
  const got = []; global.wx = { openLocation: (o) => got.push(o) }
  const p = page([N(1, 1)])
  p._leadLay()
  p.data.chapterFull = true
  p.data.dice.mini = { id: 1 }
  p.data.fmStyleReady = true
  // 2026-12-27：handover-02 改为 dataset.{nodeid, ch, mini}，不再使用 detail.{type, payload}。
  p._leadAct({ currentTarget: { dataset: { nodeid: '1', ch: '1' } } })
  p._leadAct({ currentTarget: { dataset: { nodeid: '1', ch: '1', mini: '1' } } })
  A.equal(got.length, 1); A.equal(got[0].name, '站1'); A.equal(got[0].address, '路1'); A.equal(p.opened, 1)
})
test('有坐标带 pin，不依赖离屏画图或占位字段', () => {
  const p = page([N(1, 1)]); p._leadLay()
  const v = p.data.dice.leads[1]
  // 2026-12-27：handover-02 移除 _leadPaint 离屏画图，改为直接输出 pin 供 stopCard/stopMap 渲染。
  A.equal(L.methods._leadPaint, undefined)
  A.deepEqual([v.card, v.lead, v.pin.nodeId, v.pin.state], [true, true, 1, 'target'])
  A.deepEqual([v.hold, v.room, v.map], [undefined, undefined, undefined])
})
test('页面里：小地图接 onDiceLead，前几章与章首用 stopCard 展示领路卡', () => {
  const s = fs.readFileSync(path.join(X, 'pages/play/index.wxml'), 'utf8')
  // 2026-12-27：handover-02 将章首与前几章切到 stopCard 模板，仅顶栏小地图保留 catchtap="onDiceLead"。
  A.equal(s.split('catchtap="onDiceLead"').length, 2)
  A.match(s, /dice\.leads\[c\.id\] && !c\.fold/)
  A.match(s, /id="diceLead"[^>]*dice\.leads\[chapter\.id\]/)
  A.match(s, /<template is="stopCard"[^>]*m:dice\.leads\[chapter\.id\]/)
})
test('没坐标的写地址且 pin 为空；只挑本章有坐标或地址的未完成站，不跨章泄露', () => {
  const p = page([N(1, 1, { lat: null, lng: null }), N(2, 2)]); p._leadLay(); const v = p.data.dice.leads[1]
  // 2026-12-27：handover-02 id 保留原类型，无坐标时 pin 为 null，不再跨章提前显示下一章站名。
  A.deepEqual([v.id, v.addr, v.pin], [1, '路1', null])
  const q = page([N(1, 1, { lat: null, lng: null, address: '' }), N(2, 2), N(3, 2)]); q._leadLay(); A.equal(q.data.dice.leads[1], undefined)
  const r = page([N(1, 1, { done: true }), N(2, 2)]); r.data.chapter = { id: 2 }; r._leadLay(); A.equal(r.data.dice.leads[2].name, '站2')
  const s = page([N(1, 1, { lat: null, lng: null, address: '' }), N(2, 2, { locked: true })]); s._leadLay(); A.equal(s.data.dice.leads[1], undefined, '锁着的站名不露')
})
