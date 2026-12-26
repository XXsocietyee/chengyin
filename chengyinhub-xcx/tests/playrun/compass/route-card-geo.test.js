'use strict'
// 只用 fly-film 已有的虚构线路和假画布。真实的卡片、投影、清单校验和四套底纹都跑一遍。
const test = require('node:test'), assert = require('node:assert/strict')
const fs = require('node:fs'), { createRequire } = require('node:module')
const RF = require('../../../pages/play/utils/route-fly.js'), F = require('../../../pages/playkit/utils/film.js')
const S = require('../fly-film/sample.js')
const file = require.resolve('../../../subpackagePass/run-passport/lib/card.js')
const req = createRequire(file)
req.async = (id) => Promise.resolve(req(id))

function page(look = 'paper') {
  const layout = RF.layoutFromManifest(S.manifest())
  Object.assign(layout, { dll: [0, 0], img: { dark: 'map.jpg' }, film: null })
  return { data: { topicId: 1, nodes: S.nodes(), dice: { look, pal: 'blue' } },
    _flyFor: '1', _flyLayout: layout, _flyLocal: 'map.jpg', _routeState: { sessionId: 'a' } }
}

function setup(t) {
  const old = global.wx, log = [], images = [], timers = new Map(), mod = { exports: {} }
  const later = (fn, ms) => { timers.set(ms, fn); return ms }
  new Function('module', 'require', 'setTimeout', 'clearTimeout', fs.readFileSync(file, 'utf8'))(mod, req, later, (id) => timers.delete(id))
  const { cardOf, mark } = mod.exports
  const w = { log, images, cardOf, mark, timers }
  let seq = 0
  global.wx = {
    getWindowInfo: () => ({ pixelRatio: 2 }),
    createOffscreenCanvas({ width, height }) {
      const cv = { width, height }, main = width === 800 && height === 880
      if (main) w.cv = cv
      const props = {
        measureText: (s) => ({ width: [...s].length * 14 }),
        createImageData: (a, b) => ({ width: a, height: b, data: new Uint8ClampedArray(a * b * 4) }),
        getImageData: () => ({ data: [0, 0, 0, w.empty ? 0 : 255] }),
      }
      cv.getContext = () => new Proxy(props, { get: (o, k) => o[k] || ((...args) => {
        if (main) log.push([k, ...args.map((a) => typeof a === 'object' ? a.url || 'texture' : a)])
        return { addColorStop() {} }
      }) })
      cv.createImage = () => ({
        set src(url) {
          if (!url) return
          images.push(url); this.url = url; this.width = 1000; this.height = 1800
          if (w.slow) w.late = this.onload
          else this.onload()
        },
      })
      return cv
    },
    canvasToTempFilePath(o) {
      if (w.hold) w.save = o.success
      else o.success({ tempFilePath: 'card-' + (++seq) })
    },
  }
  t.after(() => { global.wx = old })
  w.render = async (p) => {
    log.length = 0; images.length = 0
    const url = await cardOf(p)
    assert.ok(url); assert.equal(w.cv.width, 0); assert.equal(timers.size, 0)
    const calls = (k) => log.filter((a) => a[0] === k)
    return { spots: mark({}, url).spots, words: calls('fillText').map((a) => a[1]),
      lines: calls('lineTo'), maps: calls('drawImage').filter((a) => a[1] !== 'texture') }
  }
  return w
}

for (const look of ['paper', 'cyber', 'stardust', 'survival']) test(look + '：完成时保留清单的弯折和站位，中途只画已到的部分', async (t) => {
  const w = setup(t), p = page(look)
  p._flyRF = () => RF
  const full = await w.render(p)
  assert.equal(full.spots.length, S.N)
  const [, src, x, y, width, height] = full.maps[0]
  assert.equal(src, 'map.jpg')
  const onMap = (q, pt) => {
    assert.ok(Math.abs(q.x - (x + pt.x * width / 1000)) < .01)
    assert.ok(Math.abs(q.y - (y + pt.y * height / 1800)) < .01)
  }
  full.spots.forEach((q, i) => {
    assert.ok(q.x > q.r && q.x < 1 - q.r && q.y > q.r && q.y < 1 - q.r)
    onMap({ x: q.x * 400, y: q.y * 440 }, p._flyLayout.stopPts[i])
  })
  assert.equal(full.lines.length, 40 + (look === 'cyber' ? 5 * S.N : 0))
  full.lines.slice(0, 40).forEach(([, a, b], i) => onMap({ x: a, y: b }, p._flyLayout.path[i + 1]))
  p.data.nodes = p.data.nodes.map((n, i) => i < 2 ? n : { done: false, get name() { throw Error('读了未到站') }, get lat() { throw Error('读了未到站坐标') } })
  const half = await w.render(p)
  assert.equal(half.spots.length, 2)
  assert.deepEqual(half.words.filter((s) => /^\d+$/.test(s)), ['1', '2'])
  assert.equal(half.lines.length, 8 + (look === 'cyber' ? 10 : 0))
  assert.notDeepEqual(half.spots, full.spots.slice(0, 2))
})

test('同站数异地形，只有经纬度按方位画点；不拿现算平滑线、预览线、个人轨迹连站', async (t) => {
  const w = setup(t), p = page()
  const nodes = p.data.nodes.slice(0, 3)
  p.data.nodes = nodes; p._flyLayout = RF.layoutFromCoords(nodes.map((n) => [n.lng, n.lat]))
  p.data.fmPolyline = [{ points: nodes }]; p._trail = { points() { throw Error('不读轨迹') } }
  const a = await w.render(p)
  p.data.nodes = nodes.map((n, i) => ({ done: true, name: n.name, latitude: String(n.lat), longitude: String(nodes[2 - i].lng) }))
  const b = await w.render(p)
  assert.ok(a.spots[0].x < a.spots[1].x && b.spots[0].x > b.spots[1].x)
  assert.ok(a.spots[0].y > a.spots[1].y)
  assert.deepEqual([a.lines, b.lines, a.maps, b.maps], [[], [], [], []])
})

test('跳站、未到、缺坐标均断开；全无坐标才排抽象图，空白局不出图', async (t) => {
  const w = setup(t), p = page()
  p.data.nodes[1].skipped = true; p.data.nodes[3].done = false; p.data.nodes[4].lat = 91
  const a = await w.render(p)
  assert.equal(a.spots.length, 3); assert.equal(a.lines.length, 0)
  assert.deepEqual(a.words.filter((s) => /^\d+$/.test(s)), ['1', '2', '4'])
  p.data.nodes = [{ name: '甲', done: true, lat: 0, lng: 1 }, { name: '未到', done: false }, { name: '乙', done: true, lat: 'x', lng: 1 }]
  const b = await w.render(p)
  assert.deepEqual(b.words, ['甲', '乙', '1', '2']); assert.equal(b.maps.length, 0)
  p.data.nodes = [{ name: '未到', done: false }]
  assert.equal(await w.cardOf(p), '')
})

test('坐标偏了、换线路、站序错了都不用旧图；底图透明时保留可信的路', async (t) => {
  const w = setup(t)
  for (const change of [(p) => { p.data.nodes[1].lng += .01 }, (p) => { p._flyFor = '2' }, (p) => p._flyLayout.stopPts.reverse()]) {
    const p = page(); change(p)
    const r = await w.render(p)
    assert.equal(r.spots.length, S.N); assert.deepEqual([r.lines, w.images], [[], []])
  }
  w.empty = true
  const r = await w.render(page())
  assert.equal(r.maps.length, 0); assert.equal(r.lines.length, 40)
})

test('多一个起点不串站，坏路段不补直线，单站照常落在地图上', async (t) => {
  const w = setup(t), p = page()
  p.data.nodes.shift()
  p._flyLayout.path[10] = { x: Infinity, y: 0 }
  const a = await w.render(p)
  assert.equal(a.spots.length, S.N - 1); assert.equal(a.lines.length, 24)
  p.data.nodes.slice(1).forEach((n) => { n.done = false })
  const b = await w.render(p)
  assert.equal(b.maps.length, 1); assert.equal(b.lines.length, 0); assert.equal(b.spots.length, 1)
  assert.ok(Math.abs(b.spots[0].x - .5) < .001)
})

test('开场片只用本皮肤的无标注末帧，和它的末帧坐标共同缩放；越界和乱序退回清单', async (t) => {
  const w = setup(t), p = page(), end = F.endOf(S.camera())
  const film = p._flyLayout.film = { key: 'paper-blue', end, map: 'frame.jpg', last: '有站名.jpg' }
  const a = await w.render(p), [, src, x, y, width, height] = a.maps[0]
  assert.equal(src, film.map)
  a.spots.forEach((s, i) => {
    const [u, v] = end.route[end.at[i]]
    assert.ok(Math.abs(s.x * 400 - x - u * width) < .01 && Math.abs(s.y * 440 - y - v * height) < .01)
  })
  for (const change of [() => { film.key = 'paper-red' }, () => { film.end.at.reverse() }, () => { film.end.route[1][1] = 2 }]) {
    film.key = 'paper-blue'; film.end = F.endOf(S.camera()); change()
    assert.equal((await w.render(p)).maps[0][1], 'map.jpg')
  }
})

const turn = () => new Promise((ok) => setImmediate(ok))
test('慢网：不等底图也能印路；迟到的解码不重画', async (t) => {
  const w = setup(t); w.slow = true
  const result = w.render(page()); await turn()
  w.timers.get(1200)()
  const r = await result
  assert.equal(r.maps.length, 0); assert.equal(r.lines.length, 40)
  const before = w.log.length; w.late(); await turn(); assert.equal(w.log.length, before)
})

test('换局、离页、进度改变或超时后导出成功，都不回填图和站位', async (t) => {
  const w = setup(t); w.hold = true
  for (const change of [(p) => { p._routeState.sessionId = 'b' }, (p) => { p._playDisposed = true }, (p) => { p.data.dice.pal = 'red' }, (p) => { p._passJob = {} }, (p) => { p.data.nodes[0].done = false }, () => w.timers.get(8000)()]) {
    const p = page(), result = w.cardOf(p); await turn()
    change(p); await turn(); w.save({ tempFilePath: 'late.jpg' })
    assert.equal(await result, ''); await turn()
    assert.equal(w.mark({}, 'late.jpg').spots, undefined); assert.equal(w.cv.width, 0)
  }
})

// 走真实的书页裁切，检查 mark 交给四套皮肤的归一化坐标和底图署名。
test('320 和 390 宽的书页裁好后，已走站位和地图出处都在画面内', async (t) => {
  const { measure } = require('../../../subpackagePass/run-passport/kit.js')
  const { lay } = require('../../../subpackagePass/run-passport/sum-fit.js')
  const { card } = require('../../../subpackagePass/run-passport/sum-lay.js')
  const w = setup(t)
  for (const look of ['paper', 'cyber', 'survival', 'stardust']) for (const count of [1, 2, S.N]) {
    const p = page(look)
    p.data.nodes.slice(count).forEach((s) => { s.done = false })
    const { spots } = await w.render(p), image = { width: 800, height: 880, spots }
    const credit = w.log.find((a) => a[0] === 'fillText' && a[1].includes('OpenStreetMap'))
    for (const size of [[320, 568], [390, 844]]) {
      const Z = measure(...size), { W, H } = Z, text = { title: '合成样例', said: '最后一句', image }
      const edge = look === 'paper' ? { side: W * .004, top: W * .004, bottom: W * .004, rim: .03 } :
        { side: W * .012, top: W * .012, bottom: W * .054 }
      const set = (s, w, h, f) => ({ f, h, L: [s] })
      const { pic } = look === 'paper' || look === 'cyber' ? lay(text, Z, set, edge) : card(image, text, W, H * 2, set)
      const { from } = pic
      assert.ok(credit[3] * 2 + 10 <= from.y + from.h, look + ' 署名被切')
      spots.forEach((s) => {
        const y = pic.y + (s.y * image.height - from.y) * pic.h / from.h, r = s.r * pic.w
        assert.ok(y - r >= pic.y && y + r <= pic.y + pic.h, look + ' 站被切')
        assert.ok(Math.abs(y - H) >= r, look + ' 站压中缝')
      })
    }
  }
})

test('护照补验：两种跳过标记先于站名和坐标过滤，保留相邻实走段', async (t) => {
  const w = setup(t), p = page()
  const hidden = { get name() { throw Error('读了隐藏站名') }, get lat() { throw Error('读了隐藏站位') } }
  const omit = (flags) => Object.assign(Object.create(hidden), { done: true }, flags)
  p.data.nodes[1] = omit({ completionMode: 'SKIPPED' })
  p.data.nodes[3] = omit({ skipped: true })
  p.data.nodes[4].completionMode = 'REVEALED'
  p.data.nodes[5] = omit({ done: false })
  const r = await w.render(p)
  assert.deepEqual(r.words.filter((s) => /^\d+$/.test(s)), ['1', '2', '3'])
  assert.equal(r.maps.length, 1); assert.equal(r.lines.length, 0)
  p.data.nodes[5] = S.nodes()[5]
  const full = await w.render(p)
  assert.equal(full.spots.length, 4); assert.equal(full.lines.length, 8)
  p.data.nodes = [omit({ completionMode: 'skipped' }), omit({ skipped: true })]
  assert.equal(await w.cardOf(p), '')
})

test('护照补验：无坐标的跳站也不画跨站线', async (t) => {
  const w = setup(t), p = page()
  p.data.nodes = [{ done: true, name: '甲' }, { done: true, completionMode: 'SKIPPED' }, { done: true, name: '乙' }]
  const r = await w.render(p)
  assert.equal(r.spots.length, 2); assert.equal(r.lines.length, 0)
  assert.deepEqual(r.words.filter((s) => /^\d+$/.test(s)), ['1', '2'])
})

test('护照补验：四皮肤同址站保留原锚点，错开编号，不增轨迹', async (t) => {
  const w = setup(t)
  for (const look of ['paper', 'cyber', 'stardust', 'survival']) {
    const p = page(look), [a, b] = p.data.nodes
    p._flyLayout = null
    p.data.nodes = [a, b]
    const ref = await w.render(p)
    p.data.nodes = [a, b, { ...a, doneAt: 3 }, { ...a, doneAt: 4 }, { ...a, done: false }]
    const r = await w.render(p)
    assert.deepEqual(r.spots.slice(0, 2), ref.spots)
    assert.equal(r.spots.length, 4)
    const pins = w.log.filter(([k, s]) => k === 'fillText' && /^\d+$/.test(s))
    assert.deepEqual(pins.map((p) => p[1]), ['1', '2', '3', '4'])
    pins.forEach(([, , x, y], i) => {
      assert.ok(Math.abs(x - r.spots[i].x * 400) < .01 && Math.abs(y - r.spots[i].y * 440) < .01)
      assert.ok(x >= 43 && x <= 357 && y >= 57 && y <= 379)
      for (const [, , u, v] of pins.slice(0, i)) assert.ok(Math.max(Math.abs(u - x), Math.abs(v - y)) >= 28, look)
    })
    assert.equal(r.lines.length, 2 * ref.lines.length)
  }
})

test('护照补验：清单回到同址时只移站牌，弯折和终点仍在原位', async (t) => {
  const w = setup(t), p = page(), { path, stopPts } = p._flyLayout
  const [a, , b] = p.data.nodes
  b.lat = a.lat; b.lng = a.lng
  p.data.nodes.slice(3).forEach((n) => { n.done = false })
  const end = stopPts[2].k
  path[end] = { ...path[0] }
  Object.assign(stopPts[2], { x: path[0].x, y: path[0].y })
  const r = await w.render(p), [, , x, y, width, height] = r.maps[0]
  assert.notDeepEqual(r.spots[0], r.spots[2])
  assert.equal(r.lines.length, end)
  r.lines.forEach(([, u, v], i) => {
    assert.ok(Math.abs(u - x - path[i + 1].x * width / 1000) < .01)
    assert.ok(Math.abs(v - y - path[i + 1].y * height / 1800) < .01)
  })
})
