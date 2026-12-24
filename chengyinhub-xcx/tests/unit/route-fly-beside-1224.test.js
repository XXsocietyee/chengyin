'use strict'
// 分完点那张路线图：走过的线是一根，末端就是「我」脚下；线不从「跳过」底下过；「我」、旗、「起点」「终点」、站号整条时间线都不叠；星尘、城市底下垫掷骰那一屏的远景，不另下
const test = require('node:test'), assert = require('node:assert/strict'), path = require('path'), fs = require('fs')
const X = path.join(__dirname, '../..'), kit = path.join(X, 'pages/playkit'), RF = require(path.join(kit, 'components/route-fly/timeline.js')), LAY = require(path.join(X, 'pages/play/utils/route-fly.js'))
const { beside, opening, chop, head, slide, frames, keep, under, away, move, R, PIN, DOT, LAB, FLAG, LONG, stem } = require(path.join(kit, 'components/route-fly/beside.js')), far = require(path.join(kit, 'utils/far.js'))
const GEO = [[.001, .001], [.0009, .0021], [.0019, .003], [.0014, .0043], [.0027, .0051], [.0041, .0046], [.005, .006], [.0044, .0074]]
const ROADS = { 两站: LAY.layoutFromOrder(2), 三站: LAY.layoutFromOrder(3), 八站: LAY.layoutFromOrder(8), 十二站: LAY.layoutFromOrder(12), 样例坐标: LAY.layoutFromCoords(GEO), 倒着走: LAY.layoutFromCoords(GEO.slice().reverse()) }
const lap = (a, b) => Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > 0 && Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > 0

function walk(L, W, H, look, leg) {
  const top = leg == null ? 0.6 : 0.52, tls = leg == null ? [true, false].map((quick) => opening(L, { W, H, quick })) : [RF.legTimeline(L, { W, H, a: leg, b: leg + 1, meters: 300, minutes: 4 })], pts = L.stopPts, bad = []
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
test('「我」贴着线头：左右不挪，圆的底边落在线的末端；只有碰到牌子才往上抬；算两次一样', () => {
  for (const k in ROADS) for (const [W, H] of [[320, 568], [390, 844], [430, 932]]) for (const look of ['', 'survival']) {
    const L = ROADS[k], tl = opening(L, { W, H, quick: true }), a = beside(tl, L, { W, H, top: 0.6, look }), b = beside(tl, L, { W, H, top: 0.6, look }), pts = L.stopPts; let flat = 0, all = 0
    for (let t = 0; t <= tl.T_END; t += 16) {
      const o = a.me(t), f = tl.frameAt(t), at = (q) => RF.project(f.cam, q, W, H, 0.6), m = at(f.me); assert.deepEqual(o, b.me(t)); assert.equal(o[0], 0, '往旁边挪了'); assert.ok(o[1] <= -R, `${t} 圆沉到线头下面 ${o[1]}`); all++; if (o[1] === -R) flat++
      if (!m || o[1] > -R - 1) continue
      // 抬起来了：放回线头上就会碰到东西（前后一格也算）
      const near = [t - 16, t, t + 16].some((u) => { const g = tl.frameAt(Math.max(0, Math.min(tl.T_END, u))), p = (q) => RF.project(g.cam, q, W, H, 0.6), c = p(g.me), s = p(pts[0]), e = p(pts[pts.length - 1]); return c && pts.slice(1, -1).map((q) => [PIN[look] || PIN[''], q, 1.2]).concat([[DOT, pts[0], 1], [LAB[a.start], pts[0], 1], [FLAG[a.flag], pts[pts.length - 1], 1]]).some(([box, q, z]) => { const w = p(q); return w && away(c.x, c.y - R, move(box, w, z)) < R + 6 }) })
      assert.ok(near, `${k} ${W} ${t} 没碰到也抬了 ${o[1]}`)
    }
    if (k === '八站' || k === '三站') assert.ok(flat > all * 0.1, `${k} 贴着线头的只有 ${flat}/${all}`)
  }
})
test('走过的线是一根：每一格从起点连到「我」脚下，中间没有空段，前面没有多出来的', () => {
  for (const k in ROADS) for (const leg of [null, 0]) for (const quick of leg == null ? [true, false] : [true]) {
    const L = ROADS[k], W = 390, H = 844, tl = leg == null ? opening(L, { W, H, quick }) : RF.legTimeline(L, { W, H, a: 0, b: 1, meters: 300, minutes: 4 }), segs = chop(L), T = tl.T_END, step = quick ? 16 : 25, ts = [], ds = []
    assert.ok(segs.length <= 90, k + segs.length); segs.forEach((g, i) => { if (i) { const p = segs[i - 1], e = head([p], p.c + p.len); assert.ok(Math.abs(p.c + p.len - g.c) < 0.2, '两段接不上'); assert.ok(Math.hypot(e.x - g.x, e.y - g.y) < 1.5, `${k} 第 ${i} 段接头错开`) } })
    for (let t = 0; ; t = Math.min(T, t + step)) { ts.push(t / T); ds.push(tl.frameAt(t).d); if (t >= T) break }
    const keys = segs.map((g) => frames(g, ts, ds)); keys.forEach((q) => { if (q) q.forEach((v, i) => { if (i) assert.ok(v[0] > q[i - 1][0], '关键帧的时刻要往前走') }) })
    const lerp = (q, u) => { let i = 1; while (i < q.length - 1 && q[i][0] < u) i++; const a = q[i - 1], b = q[i]; return a[1] + (b[1] - a[1]) * Math.max(0, Math.min(1, (u - a[0]) / (b[0] - a[0]))) }
    for (let t = 0; t <= T; t += 16) {
      let i = 1; while (i < ts.length - 1 && ts[i] * T < t) i++; const d = ds[i - 1] + (ds[i] - ds[i - 1]) * Math.max(0, Math.min(1, (t / T - ts[i - 1]) / (ts[i] - ts[i - 1])))
      // 露出来的：视图层动画的关键帧插出来的，和按这一刻算的，两种都查
      for (const show of [(g, n) => g.len + (keys[n] ? lerp(keys[n], t / T) : ds[0] >= g.c + g.len ? 0 : -g.len - 200), (g) => g.len + slide(g, d)]) {
        let end = 0, open = true
        segs.forEach((g, n) => { const v = show(g, n); if (v > 0.05) { assert.ok(open, `${k} ${t}ms 第 ${n} 段前面断了`); end = g.c + v } if (v < g.len - 0.3) open = false })
        assert.ok(Math.abs(end - d) < 0.6, `${k} ${t}ms 线到 ${end}，「我」在 ${d}`)
      }
    }
  }
})
test('线不从「跳过」底下过：按钮四周 12 个点，320 到 430 宽、两种长短、每 16 毫秒一格', () => {
  for (const k in ROADS) for (const [W, H] of [[320, 568], [320, 693], [360, 780], [375, 667], [390, 844], [414, 896], [430, 932]]) for (const quick of [true, false]) {
    const L = ROADS[k], tl = opening(L, { W, H, quick }), r = keep(W, H); let run = 0
    for (let t = 0; t <= tl.T_END; t += 16) { const f = tl.frameAt(t); run = under(f.cam, L.path, r, W, H, 0.6) ? run + 1 : 0; assert.ok(run < 2, `${k} ${W}×${H} ${quick} ${t}ms 压着跳过`) }   // 线从按钮右边换到左边，最多擦过一格
    assert.ok(!run, `${k} ${W}×${H} 停下来还压着`); assert.ok(!under(tl.frameAt(0).cam, L.path, r, W, H, 0.6), `${k} ${W}×${H} 起步就压着`)
  }
})
test('三种画法用同一个位置：视图层动画、Skyline、写死的一帧', () => {
  const js = fs.readFileSync(path.join(kit, 'components/route-fly/index.js'), 'utf8'), sky = fs.readFileSync(path.join(kit, 'components/route-fly/fly-sky.js'), 'utf8')
  assert.match(js, /push\('m', at\(f\.me, 1, this\._by \? this\._by\.me\(t\)/); assert.match(js, /at\(f\.me, 'm', this\._by \? this\._by\.me\(f\.t\)/); assert.match(sky, /c\._by \? c\._by\.me\(t\)/)
  assert.match(js, /card\.dice \? BY\.beside\(/, '没开掷骰的照旧'); assert.match(js, /card\.dice \? BY\.opening\([^\n]* : RF\.timeline\(/)
  assert.match(js, /this\._tl\.frameAt = \(t\) => \{ const f = at\(t\); f\.me = BY\.head\(cut, f\.d\)/); assert.match(js, /BY\.frames\(g, ts, ds\)/); assert.match(sky, /segU\(p, run, n, s\.c, s\.len\)/)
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
  for (const [W, H] of [[320, 568], [390, 844]]) for (let t = 0, tl = opening(L, { W, H, quick: true }), was = null; t <= tl.T_END; t += 16) {
    const s = far.shift(tl.frameAt(t).cam, L, W, H); assert.ok(Math.abs(s[0]) <= W * 0.1 && s[1] <= H * 0.05 && s[1] >= -H * 0.17); if (was) assert.ok(Math.hypot(s[0] - was[0], s[1] - was[1]) < 3); was = s
  }
})

test('「我」抬起来时和线头之间有一根细杆：长短 = 抬了多少，脚在线头上，三条路都接了', () => {
  assert.equal(stem([0, -22]), 0); assert.equal(stem([0, -70]), 48);
  const read = (f) => require('node:fs').readFileSync(require('node:path').resolve(__dirname, '../../pages/playkit/components/route-fly', f), 'utf8')
  assert.match(read('index.wxml'), /id="mkt" wx:if="\{\{card\.dice\}\}"/)
  assert.match(read('index.js'), /push\('t', q\)/); assert.match(read('index.js'), /--kt:' \+ BY\.stem/); assert.match(read('index.js'), /sels\.push\('#mkt'\)/); assert.match(read('fly-sky.js'), /a\('#mkt', mkU\(p, cam, n, g, me, 5, null, R\)\)/)
  for (const look of ['stardust', 'paper', 'survival']) assert.match(read('index.wxss'), new RegExp(`look-${look} \\.m3stem`))
})
