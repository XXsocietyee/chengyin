'use strict'
// 业主 12-26：每章一开头就有一张卡写着去哪，边走边读。
const test = require('node:test'), A = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const X = path.join(__dirname, '../../..'), L = require(path.join(X, 'pages/play/utils/dice-lead.js'))
const N = (nodeId, chapterId, more) => Object.assign({ nodeId, chapterId, name: '站' + nodeId, address: '路' + nodeId, lat: 31.2 + nodeId / 500, lng: 121.4, done: false }, more)
function page(nodes, more) {
  const p = Object.assign({ data: { dice: { on: true, look: 'paper', pal: 'default' }, chapter: { id: 1 }, nodes, gpsOk: false }, sets: 0, _loc: null, painted: [], opened: 0, openStoryMap() { this.opened += 1 } }, L.methods, more)
  p._diceSet = function (o) { const d = this.data.dice; if (Object.keys(o).some((k) => JSON.stringify(d[k]) !== JSON.stringify(o[k]))) this.sets += 1; Object.assign(d, o) }
  p._leadPaint = function (ch, n) { this.painted.push([ch, n.nodeId]) }
  return p
}
test('挑这一章第一个要走过去的站：在家那一站、做完的、锁着的、别章的都不算', () => {
  const nodes = [N(1, 1, { lat: null, lng: null }), N(2, 1, { locked: true }), N(3, 1), N(4, 2)]
  A.equal(L.pick(page(nodes).data).nodeId, 3)
  A.equal(L.pick({ ...page(nodes).data, chapter: { id: 1, ending: true } }), null)
  A.equal(L.pick({ ...page(nodes).data, isPreview: true }), null)
})
test('一章一张，做完也不换、不撤；翻到下一章前一章那张还在', () => {
  const nodes = [N(1, 1), N(2, 1), N(3, 2)], p = page(nodes)
  p._leadLay(); A.equal(p.data.dice.leads[1].name, '站1'); A.equal(p.data.dice.leads[1].addr, '路1')
  nodes[0].done = true; p._leadLay(); A.equal(p.data.dice.leads[1].id, '1'); A.equal(p.data.dice.leads[1].done, true); A.equal(p.data.dice.leads[1].k, '去过了')
  nodes[1].done = true; p.data.chapter = { id: 2 }; p._leadLay()
  A.deepEqual(Object.keys(p.data.dice.leads), ['1', '2']); A.equal(p.data.dice.leads[2].name, '站3'); A.deepEqual(p.painted, [['1', 1], ['2', 3]])
  const n = p.sets; p._leadLay(); p._leadLay(); A.equal(p.sets, n, '没变就不写')
})
test('几分钟：有定位按人算，没有按做完的上一站算，都没有就不写；没解出来的地址不写', () => {
  const nodes = [N(1, 1, { done: true }), N(2, 1, { addressHidden: true })], p = page(nodes)
  p._leadLay(); A.equal(p.data.dice.leads[1].k, '走过去 3 分钟'); A.equal(p.data.dice.leads[1].addr, '')
  p.data.gpsOk = true; p._loc = { lat: nodes[1].lat, lng: 121.401 }; p._leadLay(); A.equal(p.data.dice.leads[1].k, '走过去 2 分钟')
  const q = page([N(5, 1)]); q._leadLay(); A.equal(q.data.dice.leads[1].k, '这一章去')
})
test('没开掷骰、只读回看都不放', () => {
  const p = page([N(1, 1)]); p.data.dice.on = false; p._leadLay(); A.equal(p.data.dice.leads, undefined)
  const q = page([N(1, 1)]); q._chapterReadCursor = { }; q._leadLay(); A.equal(q.data.dice.leads, undefined)
})
test('去这里开微信地图的那一站，看地图开整条路线', () => {
  const got = []; global.wx = { openLocation: (o) => got.push(o) }
  const p = page([N(1, 1)]); p._leadAct({ detail: { type: 'stop-how', payload: { id: '1' } } }); p._leadAct({ detail: { type: 'stop-map', payload: { id: '1' } } })
  A.equal(got.length, 1); A.equal(got[0].name, '站1'); A.equal(got[0].address, '路1'); A.equal(p.opened, 1)
})
test('图画不出来：卡照样出来，不留空格', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  global.wx = { getWindowInfo: () => ({ windowWidth: 390 }) }
  const p = page([N(1, 1)]); p._leadLay(); A.deepEqual([p.data.dice.leads[1].hold, p.data.dice.leads[1].room], [true, true])
  const was = L.methods._leadPaint.call(p, '1', p.data.nodes[0]); t.mock.timers.tick(3000); await was
  A.deepEqual([p.data.dice.leads[1].hold, p.data.dice.leads[1].room, p.data.dice.leads[1].map], [false, false, ''])
})
test('页面里：章首和前几章各一处，都接了动作；这一章只有一站时不再列一遍站名', () => {
  const s = fs.readFileSync(path.join(X, 'pages/play/index.wxml'), 'utf8')
  A.equal(s.split('bind:act="onDiceLead"').length, 3); A.match(s, /dice\.leads\[c\.id\] && !c\.fold/)
  A.equal(s.split('!(dice.leads[chapter.id] &&').length, 3)
})
test('每一章都有：没坐标的写地址、不画图、没有「去这里」；整章在家做的写后面第一站', () => {
  const p = page([N(1, 1, { lat: null, lng: null }), N(2, 2)]); p._leadLay(); const v = p.data.dice.leads[1]
  A.deepEqual([v.id, v.addr, v.nav, v.room, v.hold], ['1', '路1', false, false, false]); A.deepEqual(p.painted, [])
  const q = page([N(1, 1, { lat: null, lng: null, address: '' }), N(2, 2), N(3, 2)]); q._leadLay(); A.equal(q.data.dice.leads[1].name, '站2'); A.equal(q.data.dice.leads[1].nav, true)
  const r = page([N(1, 1, { done: true }), N(2, 2)]); r.data.chapter = { id: 2 }; r._leadLay(); A.equal(r.data.dice.leads[2].name, '站2')
  const s = page([N(1, 1, { lat: null, lng: null, address: '' }), N(2, 2, { locked: true })]); s._leadLay(); A.equal(s.data.dice.leads[1], undefined, '锁着的站名不露')
})
