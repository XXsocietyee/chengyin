'use strict'
// 掷骰的大地图：真的 utils/dice-map.js 和 play-topbar.js。node --test tests/playrun/compass/map.test.js
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const X = path.join(__dirname, '../../..'); global.wx = { getWindowInfo: () => ({ windowWidth: 390 }) }
const M = require(path.join(X, 'pages/play/utils/dice-map.js')), T = require(path.join(X, 'pages/play/utils/play-topbar.js'))
const src = (f) => fs.readFileSync(path.join(X, f), 'utf8')

function page(o = {}) {
  const nodes = [1, 2, 3, 4].map((i) => ({ nodeId: i, name: '第' + i + '件', chapterId: 7, done: i === 1, lat: 31 + i / 200, lng: 121, address: '样例' }))
  const log = [], p = { log, _loc: { latitude: 31, longitude: 121 }, data: { dice: { on: true }, lookOn: true, navMap: false, chapter: { id: 7 }, nodes, nextNode: nodes[1], gpsOk: true, storyLeg: {},
    fmNodes: nodes.map((n) => ({ nodeId: n.nodeId, num: n.nodeId, lat: n.lat, lng: n.lng })), fmPolyline: [{ points: [], color: '#FFFFFF', width: 6, arrowLine: true }] },
    setData(d) { Object.keys(d).forEach((k) => { const a = k.split('.'), z = a.pop(); a.reduce((q, i) => q[i], p.data)[z] = d[k] }) },
    onDiceFeel() { log.push('震') }, _flushTrail() {}, openMapPopup() { log.push('旧弹层') }, _startHeading() {}, _stopHeading() {} }
  const top = T.methods(() => {}); Object.assign(p, M.methods(), { onNavTap: top.onNavTap, _setNav: top._setNav, foldNavMap: top.foldNavMap }, { openStoryMap() { if (!p._diceMapOpen()) log.push('没接') } }, o.page); Object.assign(p.data, o.data)
  return p
}
test('罗盘 → 小地图 → 整条路线；旧的导航卡不再出现', () => {
  const p = page(); p.onNavTap(); assert.equal(p.data.navMap, true); assert.ok(!p.data.storyMap); p.onNavTap(); assert.equal(p.data.storyMap, true); assert.equal(p.data.storyLeg.all, true)
  assert.equal(p.data.dice.map.fit.length, 4); assert.ok(!p.log.includes('旧弹层')); assert.equal(p._flyPlan, null, '不自己飞去下一站')
  const q = page({ data: { dice: { on: false } } }); q.onNavTap(); assert.deepEqual([q.data.navMap, q.log[0]], [false, '旧弹层'], '没开掷骰的照旧')
})
test('线分三截：走过的、正在去的、没到的', () => {
  const p = page({ data: { nextNode: null } }), n = p.data.nodes; n[1].done = true
  const l = M.lines(n, n[2], p.data.fmPolyline[0]); assert.deepEqual(l.map((x) => x.points.length), [2, 2, 2]); assert.deepEqual(l.map((x) => !!x.dottedLine), [false, true, false]); assert.deepEqual(l.map((x) => !!x.arrowLine), [false, false, true])
  assert.equal(new Set(l.map((x) => x.color)).size, 3); assert.equal(M.lines(n, n[0], {}).length, 1); assert.equal(M.lines([], n[0], {}).length, 0)
})
test('卡：先写下一站；点哪一站写哪一站；点空白回来', () => {
  const p = page(); p.openStoryMap(); assert.deepEqual([p.data.dice.map.k, p.data.dice.map.name, p.data.dice.map.picked], ['下一站 · 走过去 14 分钟', '第2件', false])
  p.onDiceMapPin({ detail: { nodeId: 4 } }); assert.deepEqual([p.data.dice.map.id, p.data.dice.map.picked], ['4', true]); assert.match(p.data.dice.map.k, /^第 4 站 · 走过去 \d+ 分钟$/)
  p.onDiceMapBlank(); assert.equal(p.data.dice.map.id, '4', '跟着点站来的那一下不算'); p._mapPinAt = 0; p.onDiceMapBlank(); assert.equal(p.data.dice.map.id, '2')
  p.onDiceMapPin({ detail: { nodeId: 1 } }); assert.equal(p.data.dice.map.k, '第 1 站 · 去过了')
})
test('没给定位：不写几分钟，别的都在', () => { const p = page({ data: { gpsOk: false } }); p.openStoryMap(); assert.deepEqual([p.data.dice.map.k, p.data.dice.map.name, p.data.dice.map.lines.length], ['下一站', '第2件', 2]) })
test('走着走着卡跟着变，镜头不动', () => { const p = page(); p.openStoryMap(); const f = p.data.dice.map.fit; p._loc = { latitude: 31.009, longitude: 121 }; p._diceMapSync(); assert.equal(p.data.dice.map.k, '下一站 · 走过去 2 分钟'); assert.deepEqual(p.data.dice.map.fit, f) })
test('接线：地图点站、点空白；收起时连小地图一起收', () => {
  const w = src('pages/play/index.wxml'), j = src('pages/play/index.js'); assert.match(w, /bindpintap="onDiceMapPin" bindblanktap="onDiceMapBlank" fit-points=/); assert.match(j, /if \(this\.data\.dice\.map\) \{ this\.setData\(\{ 'dice\.map': null \}\); this\.foldNavMap\(\); \}/)
  assert.match(src('components/cy/free-map/index.wxml'), /bindtap="onMapTap"/)
})
