'use strict'
// 掷骰的大地图：真的 utils/dice-map.js 和 play-topbar.js。node --test tests/playrun/compass/map.test.js
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const X = path.join(__dirname, '../../..'); global.wx = { getWindowInfo: () => ({ windowWidth: 390 }) }
const comp = module.constructor.prototype._compile; module.constructor.prototype._compile = function (c, f) { return comp.call(this, f.includes('/pages/') ? 'require.async = (id) => Promise.resolve().then(() => require(id));' + c : c, f) }   // 换个分包取文件
const M = require(path.join(X, 'pages/play/utils/dice-map.js')), T = require(path.join(X, 'pages/play/utils/play-topbar.js'))
const src = (f) => fs.readFileSync(path.join(X, f), 'utf8')

function page(o = {}) {
  const nodes = [1, 2, 3, 4].map((i) => ({ nodeId: i, name: '第' + i + '件', chapterId: 7, done: i === 1, lat: 31 + i / 200, lng: 121, address: '样例' }))
  const log = [], p = { log, _loc: { latitude: 31, longitude: 121 }, data: { dice: { on: true }, lookOn: true, navMap: false, chapter: { id: 7 }, nodes, nextNode: nodes[1], gpsOk: true, storyLeg: {},
    fmNodes: nodes.map((n) => ({ nodeId: n.nodeId, num: n.nodeId, lat: n.lat, lng: n.lng })), fmPolyline: [{ points: [], color: '#FFFFFF', width: 6, arrowLine: true }] },
    setData(d) { Object.keys(d).forEach((k) => { const a = k.split('.'), z = a.pop(); a.reduce((q, i) => q[i], p.data)[z] = d[k] }) },
    onDiceFeel() { log.push('震') }, _flushTrail() {}, openMapPopup() { log.push('旧弹层') }, _startHeading() {}, _stopHeading() {} }
  const top = T.methods(() => {}); Object.assign(p, M.methods(), { onDiceMapPin(e) { p._mapPin(e) }, onDiceMapBlank() { p._mapBlank() } }, { onNavTap: top.onNavTap, _setNav: top._setNav, foldNavMap: top.foldNavMap }, { openStoryMap() { if (!p._diceMapOpen()) log.push('没接') } }, o.page); Object.assign(p.data, o.data)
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

/** 整条线都没有坐标：真的 route-still.js，画布是假的 */
function flat(o = {}) {
  const own = { measureText: (t) => ({ width: [...t].length * 13 }), createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }), getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }), createRadialGradient: () => ({ addColorStop() {} }), createLinearGradient: () => ({ addColorStop() {} }) }
  const made = []; let n = 0
  Object.assign(global.wx, { getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844, pixelRatio: 3 }), createOffscreenCanvas: (q) => { const c = Object.assign({ getContext: () => new Proxy({ canvas: c }, { get: (a, k) => (k in a ? a[k] : own[k] || (() => {})), set: (a, k, v) => { a[k] = v; return true } }), createImage: () => ({ set src(v) { setTimeout(() => this.onload && this.onload()) }, width: 10, height: 10 }) }, q); made.push(c); return c },
    canvasToTempFilePath: (q) => { n += 1; if (o.bad) q.fail(new Error('画不出')); else q.success({ tempFilePath: 'wxfile://' + n + '.jpg' }) } })
  const p = page({ page: Object.assign({ _flyUnder: () => ({}), closeStoryMap() { p.setData({ storyMap: false, 'dice.map': null }) } }, o.page), data: { dice: { on: true, look: 'paper', pal: 'default' }, chrome: { contentTop: 88 }, gpsOk: false } })
  p.data.nodes.forEach((x) => { x.lat = x.lng = '' }); p.data.fmNodes = []; p.made = made; p.shots = () => n
  return p
}
const until = async (ok) => { for (let i = 0; i < 200 && !ok(); i++) await new Promise((r) => setTimeout(r, 10)); assert.ok(ok()) }
test('没有坐标的主题：点罗盘就是画的那张路线图，卡马上在，每一站点得到', async () => {
  const p = flat(); p.onNavTap(); assert.deepEqual([p.data.storyMap, p.data.dice.map.flat, p.data.dice.map.name, p.data.dice.map.k, p.data.dice.map.art], [true, true, '第2件', '下一站', undefined]); assert.ok(!p.log.includes('旧弹层'))
  await until(() => p.data.dice.map.art); const m = p.data.dice.map; assert.deepEqual(m.spots.map((s) => s.id), ['1', '2', '3', '4']); m.spots.forEach((s) => assert.ok(+/width:([\d.]+)px/.exec(s.css)[1] >= 44)); assert.ok(p.made.every((c) => c.width === 0), '画布用完就还')
  p.onDiceMapPin({ detail: {}, currentTarget: { dataset: { id: '4' } } }); assert.deepEqual([p.data.dice.map.id, p.data.dice.map.k, p.data.dice.map.picked, p.data.dice.map.art], ['4', '第 4 站', true, m.art])
  p._mapPinAt = 0; p.onDiceMapBlank(); assert.equal(p.data.dice.map.id, '2')
})
test('没有坐标的主题：再点开不重画；走过一站才重画', async () => {
  const p = flat(); p.openStoryMap(); await until(() => p.data.dice.map.art); p.closeStoryMap(); p.openStoryMap(); assert.ok(p.data.dice.map.art); assert.equal(p.shots(), 1)
  p.data.nodes[1].done = true; p.data.nextNode = p.data.nodes[2]; p._diceMapSync(); await until(() => p.shots() === 2 && /2\.jpg/.test(p.data.dice.map.art)); assert.equal(p.data.dice.map.name, '第3件')
})
test('没有坐标的主题：画不出来就收起，回到原来那张卡片', async () => { const p = flat({ bad: true }), e = console.error; console.error = () => {}; try { p.openStoryMap(); await until(() => p.log.includes('旧弹层')); assert.equal(p.data.storyMap, false) } finally { console.error = e } })
