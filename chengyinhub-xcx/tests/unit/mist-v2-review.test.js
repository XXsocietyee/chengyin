'use strict'
/* 迷雾 v2 复核(2026-12-05):暂停断开、骑车以上不捡、存档体积与旧档迁移、圈的预算、抽稀后重放不倒退、
   雾带按折线描(画布调用次数不随路线长度乘以常数)、存档只在变了时写、效果续帧只挂一条。 */
const assert = require('node:assert/strict')
const test = require('node:test')
const mist = require('../../subpackageRoam/utils/mist-v2.js')
const fog = require('../../subpackageRoam/utils/mist-v2-fog.js')

const O = { lat: 31.2, lng: 121.44 }
const K = 111320
const at = (x, y) => ({ lat: O.lat - y / K, lng: O.lng + x / (K * Math.cos(O.lat * Math.PI / 180)) })
const place = (x, y, street, name) => Object.assign(at(x, y), { id: name || street + x + ',' + y, name: name || street + '小店', address: '上海市徐汇区' + street + (10 + x) + '号', cat: 'merchant' })
function block() {
  const ps = []
  for (let x = 0; x <= 300; x += 50) { ps.push(place(x, 0, '湖南路')); ps.push(place(x, -200, '乙路')) }
  for (let y = 0; y >= -200; y -= 50) { ps.push(place(0, y, '丙路')); ps.push(place(300, y, '丁路')) }
  return ps
}
function walk(g, from, to, ctx, stepM) {
  const ev = [], d = Math.hypot(to[0] - from[0], to[1] - from[1]), n = Math.ceil(d / (stepM || 4))
  for (let k = 1; k <= n; k += 1) {
    const p = at(from[0] + (to[0] - from[0]) * k / n, from[1] + (to[1] - from[1]) * k / n)
    g.walkTo(p.lat, p.lng, ctx || {}).forEach((e) => ev.push(e))
  }
  return ev
}

test('暂停后挪了位置:恢复后的第一个点只落点,中间那段不擦雾、不算走过', () => {
  const g = mist.createGame({})
  g.addPlaces(block(), O)
  const s = at(0, -100)
  g.startWalk(s.lat, s.lng)
  walk(g, [0, -100], [0, -60])
  const before = g.counts().walked
  g.breakPath()
  const far = at(300, -100) /* 暂停期间横穿了整个街块 */
  g.walkTo(far.lat, far.lng, {})
  assert.equal(g.counts().walked, before, '中间那条直线上的样点不算')
  const P = g.state().path
  assert.equal(P[P.length - 1], null, '路线在断点处断开(落点本身不擦,和原型 teleport 一样)')
  walk(g, [300, -100], [300, -60])
  assert.ok(g.counts().walked > before, '恢复后照常走')
})

test('骑车以上的速度(GDD §10):雾照散,不捡东西,向导不说话', () => {
  const g = mist.createGame({})
  g.addPlaces(block(), O)
  const f = g.debugFinds()[0]
  const s = at(0, 0)
  g.startWalk(s.lat, s.lng)
  const n0 = g.state().path.length
  const ev = g.walkTo(f.lat, f.lng, { fast: true })
  assert.ok(!ev.some((e) => e.k === 'pick'), '快的时候不捡')
  assert.ok(!ev.some((e) => e.k === 'say' && e.m.ic === 'cat' && !e.m.pri), '向导不说话')
  assert.ok(g.state().path.length > n0, '雾照散')
  const ev2 = g.walkTo(f.lat + 1 / K, f.lng, {})
  assert.ok(ev2.some((e) => e.k === 'pick' && e.find.id === f.id), '慢下来再经过就捡到')
})

test('存档 v2:整数米;v1(经纬度,只在灰度里出现过)读到就重来', () => {
  const g = mist.createGame({})
  g.addPlaces(block(), O)
  const s = at(0, 0)
  g.startWalk(s.lat, s.lng)
  walk(g, [0, 0], [300, 0])
  const st = g.state()
  assert.equal(st.v, 2)
  assert.ok(st.path.filter(Boolean).every((q) => Number.isInteger(q[0]) && Number.isInteger(q[1])))
  const h = mist.createGame({ state: { v: 1, o: [O.lat, O.lng], path: [[O.lat, O.lng]], loops: [] } })
  assert.equal(h.state().v, 2)
  assert.equal(h.state().path.length, 0)
})

test('长走:存档不超过微信单 key 1 MB 的一半;抽稀后重放,全城的街不倒退', () => {
  let t = 0
  const g = mist.createGame({ now: () => t })
  const ps = []
  for (let i = 0; i <= 10; i += 1) for (let x = 0; x <= 1000; x += 40) {
    ps.push(place(x, -i * 100, '横' + '甲乙丙丁戊己庚辛壬癸子'[i] + '路'))
    ps.push(place(i * 100, -x, '纵' + '甲乙丙丁戊己庚辛壬癸子'[i] + '路'))
  }
  g.addPlaces(ps, O)
  const s = at(0, 0)
  g.startWalk(s.lat, s.lng)
  /* 来回走 11 条横街 6 遍 ≈ 70 km:路线点超过 PATH_MAX,老的一半被抽稀过 */
  for (let rep = 0; rep < 6; rep += 1) for (let i = 0; i <= 10; i += 1) {
    const y = -i * 100
    walk(g, [i % 2 ? 1000 : 0, y], [i % 2 ? 0 : 1000, y], {}, 5); t += 1000
    walk(g, [i % 2 ? 0 : 1000, y], [i % 2 ? 0 : 1000, y - 100], {}, 5)
  }
  const saved = JSON.stringify(g.state())
  assert.ok(saved.length < 512 * 1024, '存档 ' + Math.round(saved.length / 1024) + ' KB')
  assert.ok(g.state().loops.reduce((n, L) => n + L.p.length, 0) <= 14400, '圈的顶点预算')
  const h = mist.createGame({ state: JSON.parse(saved) })
  h.addPlaces(ps, O)
  assert.ok(Number(h.hud().city) >= Number(g.hud().city), '重放 ' + h.hud().city + ' ≥ 现场 ' + g.hud().city)
})

/* 原型 punch(内 0.5×BAND_M 全擦,1.5×BAND_M 处到 0)沿路线每 STEP_M×0.53 ≈ 3.2 m 戳一次,叠出来的擦除量 */
function bandProfile(d) {
  const r0 = mist.BAND_M * 0.5, r1 = mist.BAND_M * 1.5, sp = mist.STEP_M * 0.53
  const a = (rho) => (rho <= r0 ? 1 : rho >= r1 ? 0 : (r1 - rho) / (r1 - r0))
  let acc = 0
  for (let k = 0; k < 12; k += 1) {
    let keep = 1
    for (let i = -12; i <= 12; i += 1) keep *= 1 - a(Math.hypot(d, i * sp + k / 12 * sp))
    acc += keep
  }
  return 1 - acc / 12
}
test('窄带 12 层:每层半宽就是剖面掉到 (k-.5)/12 的位置,叠到第 k 层擦掉 k/12', () => {
  const L = fog.BAND_LAYERS
  assert.equal(L.length, 12)
  let keep = 1
  L.forEach(([half, alpha], i) => {
    const k = i + 1
    assert.ok(Math.abs(bandProfile(half) - (k - 0.5) / 12) < 0.01, '第 ' + k + ' 层 ' + half + ' m')
    keep *= 1 - alpha
    assert.ok(Math.abs((1 - keep) - k / 12) < 1e-9)
  })
  assert.ok(L[11][0] > mist.BAND_M && L[0][0] <= mist.BAND_M * 1.5)
})

function fakeCtx() {
  const calls = {}
  const grad = { addColorStop() {} }
  const g = new Proxy({}, {
    get: (t, k) => (k in t ? t[k] : (k === 'createRadialGradient' ? () => grad : (...a) => { calls[k] = (calls[k] || 0) + 1; if (k === 'moveTo' || k === 'lineTo') (calls.pts || (calls.pts = [])).push([k].concat(a)) })),
    set: (t, k, v) => { t[k] = v; return true },
  })
  return { g, calls }
}
const REGION = { southwest: { latitude: 31.19, longitude: 121.43 }, northeast: { latitude: 31.21, longitude: 121.45 } }

test('雾带按折线描:stroke 次数固定,不随路线点数增长;null 处断开', () => {
  const path = []
  for (let i = 0; i < 5000; i += 1) path.push([Math.round(Math.cos(i / 300) * 600), Math.round(Math.sin(i / 300) * 600 + i / 10)])
  path.splice(2500, 0, null)
  const { g, calls } = fakeCtx()
  fog.drawMistFog(g, { width: 390, height: 844 }, REGION, { origin: [31.2, 121.44], path, t: 0, reduced: true })
  assert.equal(calls.stroke, fog.BAND_LAYERS.length, '每层一次 stroke')
  assert.ok((calls.arc || 0) < 10, '不再逐点戳圆:' + calls.arc)
  const moves = calls.pts.filter((c) => c[0] === 'moveTo').length
  assert.ok(moves >= 2, '断点后另起一笔')
})

test('雾画布:视野外的圈不画', () => {
  const { g, calls } = fakeCtx()
  const far = [[50000, 50000], [50100, 50000], [50100, 50100]]
  fog.drawMistFog(g, { width: 390, height: 844 }, REGION, { origin: [31.2, 121.44], loops: [far, far.map((q) => [q[0] + 300, q[1]])], t: 0, reduced: true })
  assert.equal(calls.fill || 0, 0)
})

/* ---------- 页面接线:一个只有 data / setData 的假页面 */
function fakePage(extra) {
  const writes = []
  global.wx = {
    setStorageSync: (k, v) => writes.push(['sync', k, JSON.stringify(v).length]),
    setStorage: (o) => writes.push(['async', o.key, JSON.stringify(o.data).length]),
    getStorageSync: () => null,
    createSelectorQuery: () => ({ select: () => ({ boundingClientRect: () => ({ exec() {} }) }) }),
  }
  global.getApp = () => ({ globalData: { features: { roamMistV2: true } }, getUserID: () => '42' })
  delete require.cache[require.resolve('../../subpackageRoam/utils/mist-v2-glue.js')]
  const glue = require('../../subpackageRoam/utils/mist-v2-glue.js') /* 接线在漫游分包,页面上由主包占位 require.async 载入 */
  const page = Object.assign({ data: Object.assign({ paused: false, reducedMotion: false }, glue.MIST_DATA), setData(p, cb) {
    Object.keys(p).forEach((k) => { const ks = k.split('.'); let o = this.data; for (let i = 0; i < ks.length - 1; i += 1) o = o[ks[i]] = Object.assign({}, o[ks[i]]); o[ks[ks.length - 1]] = p[k] })
    this.setDataCalls = (this.setDataCalls || 0) + 1
    if (cb) cb()
  } }, glue.methods(), extra || {})
  return { page, writes }
}

test('页面:存档没变不写;定期存档走异步,强制存档走同步', () => {
  const { page, writes } = fakePage()
  page._pois = block()
  page._mistSync()
  page._mistStart(at(0, 0))
  page._mistSave(true)
  const n = writes.length
  page._mistSave(true)
  assert.equal(writes.length, n, '没变过,不写')
  page._mist.hint(2) /* 存档变了 */
  page._mistSavedAt = 0
  page._mistSave()
  assert.equal(writes[writes.length - 1][0], 'async')
  const m = writes.length
  page._mistSave()
  assert.equal(writes.length, m, '15 秒内不再写')
  page._mistDispose()
})

test('页面:效果在播时只挂一条续帧计时器;HUD 只发变了的键', () => {
  const timers = []
  const realSet = global.setTimeout
  global.setTimeout = (fn, ms) => { timers.push(ms); return realSet(() => {}, 0) }
  try {
    let renders = 0
    const { page } = fakePage({ _fogMode: 'screen', _scheduleScreenFogRender() { renders += 1 } })
    page._pois = block()
    page._mistSync()
    page._mistStart(at(0, 0))
    page._mistFogMod = fog /* 真机上由 require.async 从漫游分包载入 */
    page._mistFx = [{ k: 'sweep', dots: [], t0: Date.now(), dur: 1700 }]
    const g = fakeCtx().g
    timers.length = 0
    for (let i = 0; i < 5; i += 1) page._mistDrawFog(g, { width: 390, height: 844 }, REGION)
    assert.equal(timers.filter((ms) => ms === 200).length, 1, '连画五帧也只挂一条续帧')
    page.setDataCalls = 0
    page._mistHud(true)
    page._mistHud(true)
    assert.equal(page.setDataCalls, 0, '读数没变不发 setData')
    page._mistDispose()
  } finally { global.setTimeout = realSet }
})

function loopsOf(legs) {
  const g = mist.createGame({})
  g.addPlaces([], null)
  const s = at(legs[0][0], legs[0][1])
  g.startWalk(s.lat, s.lng)
  const out = []
  for (let k = 1; k < legs.length; k += 1) walk(g, legs[k - 1], legs[k], {}, 3.5).forEach((e) => { if (e.k === 'loop') out.push(Math.round(e.area)) })
  return out
}
test('圈的去重:绕同一块两圈只算一个;8 字两个;出门绕一块原路回来一个', () => {
  assert.equal(loopsOf([[0, 0], [300, 0], [300, -200], [0, -200], [0, 0], [300, 0], [300, -200], [0, -200], [0, 0]]).length, 1, '原型这里会记 6 个')
  assert.equal(loopsOf([[0, 0], [300, 0], [300, -200], [0, -200], [0, 0], [-300, 0], [-300, 200], [0, 200], [0, 0]]).length, 2)
  assert.equal(loopsOf([[150, 150], [150, 0], [300, 0], [300, -200], [0, -200], [0, 0], [150, 0], [150, 150]]).length, 1)
  const big = loopsOf([[0, 0], [300, 0], [300, -200], [0, -200], [0, 0], [600, 0], [600, -400], [0, -400], [0, 0]])
  assert.equal(big.length, 2, '先绕小块、再绕四倍大的一圈:两个')
})

test('迷雾整包在漫游分包、按需异步载入;主包占位载入前不接管雾画布', () => {
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '../../pages/roam/mist-v2.js'), 'utf8')
  assert.match(src, /require\.async\('\.\.\/\.\.\/subpackageRoam\/utils\/mist-v2-glue\.js'\)/)
  assert.doesNotMatch(src, /require\('[^']*mist-v2(-fog|-glue)?\.js'\)/, '主包占位不同步引用分包里的迷雾代码')
  global.getApp = () => ({ globalData: { features: { roamMistV2: true } } })
  delete require.cache[require.resolve('../../pages/roam/mist-v2.js')]
  const shim = require('../../pages/roam/mist-v2.js')
  const page = Object.assign({ data: Object.assign({}, shim.MIST_DATA), setData() {} }, shim.methods())
  assert.equal(page._mistSync(), false, '测试环境没有 require.async:保持关')
  assert.equal(page._mistDrawFog(), false)
  assert.equal(page._mistEnd(), null)
})
