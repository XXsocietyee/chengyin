'use strict'
// 分完点那张路线图：「我」、旗、「起点」「终点」、站号整条时间线都不叠；星尘、城市底下垫掷骰那一屏的远景，不另下
const test = require('node:test'), assert = require('node:assert/strict'), path = require('path'), fs = require('fs')
const X = path.join(__dirname, '../..'), kit = path.join(X, 'pages/playkit'), RF = require(path.join(kit, 'components/route-fly/timeline.js')), LAY = require(path.join(X, 'pages/play/utils/route-fly.js'))
const { beside, away, move, R, PIN, DOT, LAB, FLAG, LONG } = require(path.join(kit, 'components/route-fly/beside.js')), far = require(path.join(kit, 'utils/far.js'))
const GEO = [[.001, .001], [.0009, .0021], [.0019, .003], [.0014, .0043], [.0027, .0051], [.0041, .0046], [.005, .006], [.0044, .0074]]
const ROADS = { 两站: LAY.layoutFromOrder(2), 三站: LAY.layoutFromOrder(3), 八站: LAY.layoutFromOrder(8), 十二站: LAY.layoutFromOrder(12), 样例坐标: LAY.layoutFromCoords(GEO), 倒着走: LAY.layoutFromCoords(GEO.slice().reverse()) }
const lap = (a, b) => Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > 0 && Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > 0

function walk(L, W, H, look, leg) {
  const top = leg == null ? 0.6 : 0.52, tls = leg == null ? [true, false].map((quick) => RF.timeline(L, { W, H, quick })) : [RF.legTimeline(L, { W, H, a: leg, b: leg + 1, meters: 300, minutes: 4 })], pts = L.stopPts, bad = []
  for (const tl of tls) {
    const b = beside(tl, L, { W, H, top, look, long: leg === L.stopPts.length - 2 }), FL = leg === L.stopPts.length - 2 ? LONG : FLAG; let last = {}
    for (let t = 0; t <= tl.T_END; t += 16) {
      const f = tl.frameAt(t), at = (q) => RF.project(f.cam, q, W, H, top), m = at(f.me), o = b.me(t); if (!m || m.x < 0 || m.x > W) continue
      const x = m.x + o[0], y = m.y + o[1], s = at(pts[0]), e = at(pts[pts.length - 1]), pins = pts.slice(1, -1).map((q, i) => { const p = at(q); return p && move(PIN[look] || PIN[''], p, Math.max(1, f.pin[i].sc)) })
      const all = pins.concat(s ? [move(DOT, s), move(LAB[b.start], s)] : [], e ? [move(FL[b.flag], e)] : [])
      // 镜头猛转、一格挪几十像素的时候擦到一格（16 毫秒）看不出来；连着两格才算叠
      const now = {}; all.forEach((r, i) => { if (r && away(x, y, r) < R - 1) { now[i] = 1; if (last[i]) bad.push(`${Math.round(t)}ms 第 ${i + 1} 块`) } }); last = now
      if (x < R - 1 || x > W - R + 1) bad.push(`${Math.round(t)}ms 出屏`)
      // 停下来那一格：两个字、旗不盖住站号里的数字
      if (t > tl.T_END - 40 && leg == null) pts.slice(1, -1).forEach((q, i) => { const p = at(q), n = p && [p.x - 6, p.y - 18, p.x + 6, p.y - 5]; if (n && ((s && lap(n, move(LAB[b.start], s))) || (e && lap(n, move(FLAG[b.flag], e))))) bad.push(`停下来 字压第 ${i + 1} 站`) })
    }
  }
  return bad
}
for (const [W, H] of [[320, 568], [320, 693], [390, 844], [430, 932]]) test(`${W}×${H}：起点、到站、终点都错开`, () => { for (const k in ROADS) for (const look of ['', 'survival']) assert.deepEqual(walk(ROADS[k], W, H, look).slice(0, 5), [], k + look) })
test('章间那一段也错开', () => { for (const k of ['三站', '八站', '样例坐标']) for (let a = 0; a < ROADS[k].stopPts.length - 1; a++) assert.deepEqual(walk(ROADS[k], 320, 693, '', a).slice(0, 5), [], k + a) })
test('「我」在线的旁边：离线上那一点 26～110 像素，一格挪不出一个身位；算两次一样', () => {
  const L = ROADS.八站, tl = RF.timeline(L, { W: 390, H: 844, quick: true }), a = beside(tl, L, { W: 390, H: 844, top: 0.6 }), b = beside(tl, L, { W: 390, H: 844, top: 0.6 })
  let was = null
  for (let t = 0; t <= tl.T_END; t += 16) { const o = a.me(t), d = Math.hypot(...o); assert.deepEqual(o, b.me(t)); assert.ok(d > 26 && d < 110, `${t} ${d}`); if (was) assert.ok(Math.hypot(o[0] - was[0], o[1] - was[1]) < 2 * R, `${t}`); was = o }
})
test('三种画法用同一个位置：视图层动画、Skyline、写死的一帧', () => {
  const js = fs.readFileSync(path.join(kit, 'components/route-fly/index.js'), 'utf8'), sky = fs.readFileSync(path.join(kit, 'components/route-fly/fly-sky.js'), 'utf8')
  assert.match(js, /push\('m', at\(f\.me, 1, this\._by \? this\._by\.me\(t\)/); assert.match(js, /at\(f\.me, 'm', this\._by \? this\._by\.me\(f\.t\)/); assert.match(sky, /c\._by \? c\._by\.me\(t\)/)
  assert.match(js, /card\.dice \? beside\(/, '没开掷骰的照旧')
})
test('远景：只有星尘、城市；手机里有就用，没有给包里那张，不去下', async () => {
  const p = path.join(X, 'pages/playrun/components/run-pet/store.js'), scene = require(path.join(X, 'pages/playrun/components/scene-pic/scene.js')), { store } = require(p), get = store.get, was = store.path; let asked = 0
  store.get = () => { asked++; return Promise.resolve(null) }
  try {
    for (const look of ['paper', 'survival']) assert.equal(scene.behind(look, 'default'), null)
    for (const look of ['stardust', 'cyber']) for (const pal of ['default', 'red', 'yellow', 'blue', 'white']) {
      store.path = () => ''; const a = scene.behind(look, pal); assert.equal(a.src, ''); assert.ok(fs.existsSync(path.join(X, a.tiny)), a.tiny)
      store.path = (u) => (u === scene.url(look, pal, 'far') ? '/手机里' : ''); assert.equal(scene.behind(look, pal).src, '/手机里')
      assert.ok(far.dimOf(look, pal) > 0.2 && far.dimOf(look, pal) < 0.9)
    }
    assert.equal(asked, 0)
  } finally { store.get = get; store.path = was }
})
test('远景挪得慢，挪到头也不露边', () => {
  const L = ROADS.八站
  for (const [W, H] of [[320, 568], [390, 844]]) for (let t = 0, tl = RF.timeline(L, { W, H, quick: true }), was = null; t <= tl.T_END; t += 16) {
    const s = far.shift(tl.frameAt(t).cam, L, W, H); assert.ok(Math.abs(s[0]) <= W * 0.1 && s[1] <= H * 0.05 && s[1] >= -H * 0.17); if (was) assert.ok(Math.hypot(s[0] - was[0], s[1] - was[1]) < 3); was = s
  }
})
