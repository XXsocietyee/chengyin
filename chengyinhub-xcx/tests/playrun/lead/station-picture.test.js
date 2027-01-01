'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const H = require('../../helpers/route-playthrough-page.js')
require('../../helpers/net-page.js') // 小程序异步分包
const draw = require('../story-page/film-draw.js')
const RF = require('../../../pages/play/utils/route-fly.js')
const geo = require('../../../pages/playkit/utils/fly-geo.js')
const file = require.resolve('../../../pages/play/dice-card.wxml')
const tpl = draw.load(file)
tpl.tree = tpl.tpl.stopCard
const stage = fs.readFileSync(draw.PLAY + '.wxml', 'utf8').match(/<run-stage id="diceStage"[^>]+/)[0]
const event = stage.match(/bind:run="(\w+)"/)[1]
const flat = rows => rows.flatMap(r => [r, ...flat(r[3] || [])])
const tick = () => new Promise(resolve => setImmediate(resolve))

function setup(look = 'paper') {
  H.installGlobals()
  const p = H.loadPageConfig()
  const dice = { on: true, look, scene: 'story', seat: { id: 4, see: true } }
  const n = { nodeId: 4, chapterId: 1, name: '测试站', address: '试验地点', lat: 32, lng: 110 }
  const dll = geo.offset([[n.lng, n.lat]])
  const q = RF.mercPx(17, ...geo.gcjToWgs(n.lng, n.lat))
  // 清单的步行线吸附点故意偏离站点。烘图缩为四分之三。
  const L = RF.layoutFromManifest({ W: 1800, H: 1600, x0: q.x - 780, y0: q.y - 650,
    path: [[795, 657], [900, 800]], stops: [[795, 657, 0]], img: { dark: 'base.jpg' } })
  L.dll = dll
  Object.assign(p.data, { chapterFull: true, modern: true, carol: false, topicId: 1, dice,
    chapter: { id: 1 }, nextNode: n, nodes: [n], chapterParas: [] })
  Object.assign(p, { _flyFor: '1', _flyLayout: L, _flyLocal: 'local.jpg', _flyImg: 'base.jpg',
    setData(v) {
      for (const [key, value] of Object.entries(v)) {
        if (key.startsWith('dice.')) dice[key.slice(5)] = value
        else this.data[key] = value
      }
    },
    _diceSet(v) { Object.assign(dice, v) } })
  const saves = [], canvases = [], ops = []
  wx.createOffscreenCanvas = o => {
    const im = { width: 1350, height: 1200, set src(v) {
      if (v === 'crop.png') { this.width = 620; this.height = o.height }
      if (v) this.onload()
    } }
    const ctx = new Proxy({}, { get: (_, k) => (...args) => {
      ops.push([k, ...args])
      if (k === 'measureText') return { width: 110 }
      if (k === 'createRadialGradient' || k === 'createLinearGradient') return { addColorStop() {} }
      if (k === 'getImageData') return { data: Uint8ClampedArray.from({ length: 4096 }, (_, i) => i % 256) }
    } })
    const c = { ...o, createImage: () => im, getContext: () => ctx }
    canvases.push(c)
    return c
  }
  wx.canvasToTempFilePath = o => saves.push(o)
  const enter = () => p[event]({ detail: { run: { sessionId: '1', enabled: dice.on } } })
  function rows() {
    const m = dice.cards?.[n.nodeId] || dice.leads?.[n.chapterId]
    return flat(draw.tree(file, { m, look, plain: !dice.on, reducedMotion: p.data.reducedMotion }, () => null))
  }
  const pictures = () => rows().filter(r => r[1] === 'img').map(r => r[2].src)
  return { p, dice, n, L, saves, canvases, ops, enter, rows, pictures }
}

for (const look of ['paper', 'stardust', 'survival', 'cyber']) test(look + '：章首和到站共用一张真底图，针尖对准换算后的站点', async () => {
  const { enter, dice, n, saves, ops, pictures, rows, canvases } = setup(look)
  dice.seat = null
  enter()
  assert.deepEqual(pictures(), [])
  dice.seat = { id: 4, see: true }
  enter()
  await tick()
  assert.equal(saves.length, 1)
  const { canvas, success } = saves[0]
  const [, , x, y, w, h, , , W, H] = ops.find(a => a[0] === 'drawImage')
  assert.ok(Math.abs(x + w / 2 - 585) < .01 && Math.abs(y + h / 2 - 487.5) < .01)
  assert.ok(Math.abs(w / .75 * 156543.03 * Math.cos(n.lat * Math.PI / 180) / 2 ** 17 - 600) < 1)
  assert.ok(Math.abs(w / h - W / H) < .001)
  assert.ok(ops.some(a => a[0] === 'lineTo' && a[1] === W / 2 && a[2] === H / 2))
  assert.equal(ops.filter(a => a[0] === 'fillText' && /OpenStreetMap/.test(a[1])).length, 1)
  success({ tempFilePath: 'station.png' })
  await tick()
  assert.deepEqual([canvas.width, canvas.height], [1, 1])
  assert.deepEqual(pictures(), ['station.png'])
  assert.equal(rows().find(a => a[2].class === 'dc-title')[3][0][2], n.address)
  assert.equal(rows().filter(a => a[2].class?.includes('dc-go')).length, 2)
  dice.seat = null
  enter()
  await tick()
  assert.deepEqual(pictures(), ['station.png'])
  assert.equal(canvases.length, 1)
})

test('缺图、抽象底、错站、错主题、没有偏移、锁站、完成和颂歌不申请画布', async () => {
  for (const skip of [r => { r.p._flyLocal = '' }, r => { r.L.baked = false }, r => { r.n.lat += 1 },
    r => { r.p._flyFor = '2' }, r => { r.L.dll = null }, r => { r.n.locked = true },
    r => { r.n.done = true }, r => { r.p.data.carol = true }]) {
    const r = setup()
    skip(r)
    r.enter()
    await tick()
    assert.deepEqual(r.pictures(), [])
    assert.equal(r.canvases.length, 0)
  }
})

test('导出出错、退出、改锁、换章后才回来：还掉画布，不贴过期图，不重试', async () => {
  for (const how of ['fail', 'leave', 'lock', 'chapter']) {
    const r = setup()
    r.enter()
    await tick()
    assert.equal(r.saves.length, 1)
    if (how === 'leave') r.p._playDisposed = true
    if (how === 'lock') r.n.locked = true
    if (how === 'chapter') r.p.data.chapter.id++
    if (how === 'fail') r.saves[0].fail()
    else r.saves[0].success({ tempFilePath: 'old.png' })
    await tick()
    assert.deepEqual(r.pictures(), [])
    if (how === 'fail') r.enter()
    await tick()
    assert.deepEqual(r.canvases.map(c => [c.width, c.height]), [[1, 1]])
  }
})

test('图片读取失败、空白图和超时都不交付针或空框', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  for (const how of ['decode', 'empty', 'timeout']) {
    const r = setup()
    const make = wx.createOffscreenCanvas
    wx.createOffscreenCanvas = options => {
      const c = make(options)
      if (how === 'decode') c.createImage = () => ({ set src(v) { if (v) this.onerror() } })
      if (how === 'empty') c.getContext = () => ({ drawImage() {}, getImageData: () => ({ data: new Uint8ClampedArray(128) }) })
      return c
    }
    r.enter()
    await tick()
    t.mock.timers.tick(3001)
    await tick()
    r.enter()
    await tick()
    assert.deepEqual(r.pictures(), [])
    assert.equal(r.saves.length, how === 'timeout' ? 1 : 0)
    assert.deepEqual(r.canvases.map(c => [c.width, c.height]), [[1, 1]])
  }
})

test('模板从文字切到图片时，卡和两颗按钮的实测矩形不变，图在角宠避让范围内', async t => {
  const { chromium } = require('playwright')
  const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined })
  t.after(() => browser.close())
  const tab = await browser.newPage()
  const css = fs.readFileSync(file.replace('wxml', 'wxss'), 'utf8')
  for (const look of ['paper', 'cyber', 'stardust', 'survival']) {
    const r = setup(look)
    r.n.address = '测试站名长度'.repeat(5)
    r.enter()
    await tick()
    const pending = r.rows()
    r.saves[0].success({ tempFilePath: 'station.png' })
    await tick()
    const ready = r.rows()
    for (const width of [320, 360, 390, 430]) {
      await tab.setViewportSize({ width, height: 700 })
      await tab.setContent('<style>body{margin:0}' + css.replace(/([\d.]+)rpx/g, (_, n) => n * width / 750 + 'px') + '</style><div id="app" class="play look-dice"></div>')
      await tab.evaluate(draw.browser)
      const boxes = rows => tab.evaluate(rows => {
        window.PATCH(rows, {})
        return [...document.querySelectorAll('.dc,.dc-go')].map(el => el.getBoundingClientRect().toJSON())
      }, rows[0][3])
      const before = await boxes(pending)
      assert.equal(before.length, 3)
      assert.deepEqual(await boxes(ready), before, look + ' ' + width)
      assert.ok(await tab.evaluate(() => {
        const rect = s => document.querySelector(s).getBoundingClientRect()
        const a = rect('.dc-picture'), b = rect('.dc-field'), title = document.querySelector('.dc-title')
        return title.textContent.length === 30 && title.scrollHeight <= title.clientHeight + 1 &&
          title.scrollWidth <= title.clientWidth + 1 && a.height > 0 && a.top >= b.top && a.bottom <= rect('.dc-title').top && a.bottom <= b.bottom &&
          a.left >= b.left && a.right <= b.right && rect('.dc-title').bottom < rect('.dc-go').top
      }))
    }
  }
})

test('底图迟到时原站已锁不出图，换站再按可用底图出图', async () => {
  const r = setup()
  r.p._flyLocal = ''
  r.enter()
  r.p._flyLocal = 'local.jpg'
  r.n.locked = true
  r.enter()
  await tick()
  assert.equal(r.canvases.length, 0)
  r.n.locked = false
  r.n.nodeId = 5
  r.dice.seat.id = 5
  r.enter()
  await tick()
  assert.equal(r.saves.length, 1)
  r.saves[0].success({ tempFilePath: 'new.png' })
  await tick()
  assert.equal(r.dice.cards[5].picture.src, 'new.png')
})

// 走普通故事跳过开场时原有的清单请求和底图预取，保留回调以模拟慢网。
async function prefetch(r, on = false, hold = false) {
  const { p, L, dice } = r
  dice.on = on
  p._flyFor = null
  p._look = { style: dice.look.toUpperCase() }
  p._briefBg = p._maybeLeg = () => {}
  const images = [], requests = []
  let manifest
  wx.getImageInfo = o => images.push(o)
  wx.downloadFile = o => requests.push(o)
  wx.request = o => {
    requests.push(o)
    if (on && requests.length === 1) return o.success({ statusCode: 200, data: {} })
    manifest = (patch = {}) => o.success({ statusCode: 200, data: { ...L, img: { dark: 'base.jpg', light: 'base.jpg' },
      path: L.path.map(q => [q.x, q.y]), stops: L.stopPts.map(q => [q.x, q.y, q.k]), ...patch } })
    if (!hold) manifest()
  }
  // 立即应答的用例从开场飞越开始；延迟清单的用例在续玩时交给当前站决定请求。
  const opened = p._orderOpened
  if (!hold) { p.data.chapterFull = false; p._orderOpened = () => false }
  p._introSkip()
  await tick()
  if (!hold) {
    assert.equal(images.length, 1)
    p.data.chapterFull = true
    p._orderOpened = opened
  }
  return { manifest, arrive: () => images[0].success({ path: 'local.jpg' }), images, requests }
}

test('普通故事四套外观只复用路线预取的底图，缺图时保留紧凑卡', async () => {
  for (const look of ['stardust', 'paper', 'survival', 'cyber']) for (const ready of [false, true]) {
    const r = setup(look)
    const { arrive, images, requests } = await prefetch(r)
    if (ready) arrive()
    r.enter()
    await tick()
    assert.equal(r.rows().filter(row => row[2].class?.includes('dc-go')).length, 2)
    assert.equal(r.canvases.length, +ready)
    if (ready) {
      r.saves[0].success({ tempFilePath: 'ordinary.png' })
      await tick()
      r.enter()
      await tick()
      assert.deepEqual(r.pictures(), ['ordinary.png'])
      assert.equal(r.canvases.length, 1)
    } else {
      assert.ok(r.dice.cards[4].picture && !r.dice.cards[4].picture.src)
      images[0].fail()
      await tick()
      assert.equal(r.dice.cards[4].picture, undefined)
    }
    assert.deepEqual([requests.length, images.length], [1, 1])
    assert.equal(r.dice.on, false)
  }
})

test('窄屏地图按较矮的比例取景，针尖居中，保留署名', async () => {
  const r = setup()
  wx.getWindowInfo = () => ({ windowWidth: 320, windowHeight: 568 })
  r.enter()
  await tick()
  const [, , , , w, h, , , W, H] = r.ops.find(a => a[0] === 'drawImage')
  assert.ok(H < 256 && Math.abs(w / h - W / H) < .001)
  assert.ok(r.ops.some(a => a[0] === 'lineTo' && a[1] === W / 2 && a[2] === H / 2))
  assert.ok(r.ops.some(a => a[0] === 'fillText' && /OpenStreetMap/.test(a[1]) && a[3] < H))
  r.saves[0].success({ tempFilePath: 'small.png' })
  await tick()
  assert.deepEqual(r.pictures(), ['small.png'])
})

// 预取完成与滚动互相独立。图片到达后不再手动触发布局。
async function slow(on = false, lead = false) {
  const r = setup()
  if (lead) r.dice.seat = null
  const { arrive } = await prefetch(r, on)
  const selector = lead ? '#diceLead' : '#dc-4'
  let eye, measure, disconnected = true
  wx.nextTick = queueMicrotask
  wx.getWindowInfo = () => ({ windowWidth: 390, windowHeight: 844 })
  r.p.createIntersectionObserver = () => ({
    relativeToViewport() { return this },
    observe(id, cb) { if (id === selector) { eye = cb; disconnected = false } },
    disconnect() { disconnected = true }
  })
  r.p.createSelectorQuery = () => ({
    select(id) { assert.equal(id, selector); return this },
    boundingClientRect() { return this },
    exec(cb) { measure = cb }
  })
  r.enter()
  await tick()
  assert.deepEqual(r.pictures(), [])
  const rect = top => ({ top, bottom: top + 140, height: 140, width: 350 })
  return { ...r, arrive, disconnected: () => disconnected,
    seen: () => eye?.({ intersectionRatio: .01, boundingClientRect: rect(843) }),
    reply: top => measure?.([top == null ? null : rect(top)]) }
}

test('迟到的真实底图：两种故事的章首、正文在屏下且没露过时各出一张', async () => {
  for (const on of [false, true]) for (const lead of [false, true]) {
    const r = await slow(on, lead)
    r.arrive()
    await tick()
    r.reply(860)
    await tick()
    assert.equal(r.saves.length, 1)
    r.saves[0].success({ tempFilePath: 'late.png' })
    await tick()
    r.enter()
    await tick()
    assert.deepEqual(r.pictures(), ['late.png'])
    assert.equal(r.canvases.length, 1)
    assert.ok(r.disconnected())
    r.p.onUnload()
  }
})

test('清单先到，卡露面后才来图：两种故事都留好位，锁站或退出仍不画', async () => {
  for (const on of [true, false]) for (const how of ['seen', 'during', 'partial', 'above', 'unknown', 'lock', 'exit']) {
    const r = await slow(on)
    assert.ok(r.dice.cards[4].picture)
    if (how === 'seen') r.seen()
    r.arrive()
    if (how === 'during') r.seen()
    if (how === 'exit') r.p.onUnload()
    if (how === 'lock') r.n.locked = true
    r.reply(how === 'unknown' ? null : how === 'partial' ? 843 : how === 'above' ? -220 : 860)
    await tick()
    if (how !== 'exit') r.enter()
    await tick()
    if (how === 'lock' || how === 'exit') {
      assert.equal(r.canvases.length, 0, how)
      assert.deepEqual(r.pictures(), [], how)
    } else {
      assert.equal(r.saves.length, 1)
      r.saves[0].success({ tempFilePath: 'late.png' })
      await tick()
      assert.deepEqual(r.pictures(), ['late.png'])
    }
    assert.ok(r.disconnected(), how)
  }
})

test('离开主题释放临时文件引用，已排队的预取与导出不能再回写', async () => {
  for (const how of ['ready', 'export', 'prefetch']) {
    const r = how === 'prefetch' ? await slow() : setup()
    if (how !== 'prefetch') {
      r.enter()
      await tick()
      assert.equal(r.saves.length, 1)
      if (how === 'ready') {
        r.saves[0].success({ tempFilePath: 'station.png' })
        await tick()
        assert.deepEqual(r.pictures(), ['station.png'])
      }
    }
    const files = r.p._stationPics?.files
    r.p.onUnload()
    if (how === 'prefetch') r.arrive()
    if (how === 'export') r.saves[0].success({ tempFilePath: 'late.png' })
    await tick()
    assert.ok(!files?.size && !r.p._stationPics && !r.p._bareStation, how)
    assert.ok(!r.p._flyLocal, how)
    assert.deepEqual(r.pictures(), [], how)
    assert.ok(r.canvases.every(c => c.height === 1 && c.width === 1))
    if (how === 'prefetch') assert.ok(r.disconnected())
  }
})

async function expand(reduced = false) {
  const r = setup()
  r.p.data.reducedMotion = reduced
  const f = await prefetch(r, true, true)
  r.enter()
  assert.equal(r.dice.cards[4].picture, undefined)
  f.manifest()
  await tick()
  return { ...r, ...f }
}

test('先有卡再有清单，底图和导出失败都收回图位，减弱动态不淡入', async () => {
  for (const how of ['download', 'export', 'ready']) {
    const r = await expand(true)
    assert.ok(r.dice.cards[4].picture)
    if (how === 'download') r.images[0].fail()
    else {
      r.arrive()
      await tick()
      if (how === 'export') r.saves[0].fail()
      else r.saves[0].success({ tempFilePath: 'still.png' })
    }
    await tick()
    if (how === 'ready') assert.match(r.rows().find(a => a[1] === 'img')[2].style, /animation:none/)
    else assert.equal(r.dice.cards[4].picture, undefined)
    r.p.onUnload()
  }
})

test('展开中按下的按钮只办一次，抬手时即使按钮移开也不改目标，划动与取消不算点', async () => {
  const buttons = fs.readFileSync(file, 'utf8').match(/<view [^>]*class="dc-go[^>]*>/g)
  for (const i of [0, 1]) for (const mode of ['miss', 'tap', 'scroll', 'cancel']) {
    const r = await expand(), calls = []
    wx.openLocation = () => calls.push(0)
    r.p.goStop = () => calls.push(1)
    const binding = name => buttons[i].match(new RegExp(name + '="(\\w+)"'))?.[1]
    const fire = (type, y) => {
      const name = binding(type === 'tap' ? 'catchtap' : 'bind' + type)
      assert.equal(typeof r.p[name], 'function', type)
      const point = { clientX: 70, clientY: y, identifier: 1 }
      r.p[name]({ type, currentTarget: { dataset: { nodeid: 4, ch: 1, nav: i === 0 ? '1' : '' } },
        touches: [point], changedTouches: [point] })
    }
    fire('touchstart', 260)
    fire(mode === 'cancel' ? 'touchcancel' : 'touchend', mode === 'scroll' ? 310 : 260)
    if (mode === 'tap') fire('tap', 260)
    assert.deepEqual(calls, ['scroll', 'cancel'].includes(mode) ? [] : [i])
    r.p.onUnload()
  }
})

test('飞越先超时改用示意图，迟到的真清单只补站卡，不替换已在播的路线', async () => {
  const r = setup(), f = await prefetch(r, true, true)
  const flying = r.p._flyLayout = RF.layoutFromOrder(3)
  r.p._flyDrawn = true
  r.p._flyLocal = 'drawn.png'
  r.enter()
  f.manifest()
  await tick()
  f.arrive()
  await tick()
  assert.equal(r.p._flyLayout, flying)
  assert.equal(r.p._flyLocal, 'drawn.png')
  assert.equal(r.saves.length, 1)
  r.saves[0].success({ tempFilePath: 'late.png' })
  await tick()
  assert.deepEqual(r.pictures(), ['late.png'])
  r.p.onUnload()
})

test('320 长站名先卡后清单，展开前后均允许三行，按钮不先上跳', async () => {
  const r = setup()
  r.n.address = '测试站名长度'.repeat(5)
  const f = await prefetch(r, true, true)
  wx.getWindowInfo = () => ({ windowWidth: 320, windowHeight: 568 })
  r.enter()
  const lines = () => +r.rows().find(a => a[2].class === 'dc-title')[2]['max-lines']
  assert.equal(lines(), 3)
  f.manifest()
  await tick()
  assert.equal(lines(), 3)
  r.p.onUnload()
})

// 两次进门是两个页面实例。只共享小程序本地存储和文件系统。
function device() {
  const data = new Map(), disk = new Map()
  const fs = {
    statSync(path) {
      if (!disk.has(path)) throw Error('missing')
      return { size: disk.get(path) }
    },
    copyFileSync(from, to) { disk.set(to, fs.statSync(from).size) },
    unlinkSync(path) { disk.delete(path) },
    readdirSync(dir) { return [...disk.keys()].filter(k => k.startsWith(dir + '/')).map(k => k.slice(dir.length + 1)) },
    mkdirSync() {}
  }
  function open(look = 'paper', memberId = 7) {
    const r = setup(look)
    r.p._runSessionScope = () => ({ memberId, topicId: 1, routeSessionId: 8 })
    r.p._orderOpened = () => true
    wx.env = { USER_DATA_PATH: '/user' }
    wx.getFileSystemManager = () => fs
    wx.getStorageSync = k => structuredClone(data.get(k))
    wx.setStorageSync = (k, v) => data.set(k, structuredClone(v))
    return r
  }
  async function save(r, index = 0, size = 98000) {
    const path = 'tmp-' + index + '.png'
    disk.set(path, size)
    r.saves[index].success({ tempFilePath: path })
    await tick()
  }
  const files = () => [...disk.keys()].filter(k => k.startsWith('/user/'))
  async function first() {
    const r = open(), f = await prefetch(r)
    f.arrive()
    r.enter()
    await tick()
    await save(r)
    assert.equal(r.pictures().length, 1)
    r.p.onUnload()
    assert.equal(files().length, 1)
  }
  return { open, save, first, files, disk, fs }
}

test('同一账号续玩先贴小图，清单确认后不重取大图；换站才取一次', async () => {
  const d = device()
  await d.first()
  const r = d.open(), f = await prefetch(r, false, true)
  r.enter()
  assert.deepEqual(r.pictures(), d.files())
  f.manifest()
  await tick()
  assert.equal(f.images.length, 0)
  assert.equal(r.canvases.length, 0)
  assert.deepEqual(r.pictures(), d.files())
  r.n.nodeId = r.dice.seat.id = 5
  r.enter()
  r.enter()
  await tick()
  assert.deepEqual(r.pictures(), [])
  assert.equal(f.images.length, 1)
  f.arrive()
  await tick()
  await d.save(r)
  assert.equal(r.canvases.length, 1)
  assert.equal(d.files().length, 2)
  r.p.onUnload()
})

test('换外观、账号、章、坐标或清单都不能串图，文件已清时也能重新裁', async () => {
  for (const how of ['look', 'account', 'chapter', 'coords', 'manifest', 'missing']) {
    const d = device()
    await d.first()
    const r = d.open(how === 'look' ? 'cyber' : 'paper', how === 'account' ? 9 : 7)
    const f = await prefetch(r, false, true)
    if (how === 'chapter') r.p.data.chapter.id = r.n.chapterId = 2
    if (how === 'coords') r.n.lng += .0001
    if (how === 'missing') d.disk.delete(d.files()[0])
    r.enter()
    if (how !== 'manifest') assert.deepEqual(r.pictures(), [], how)
    f.manifest(how === 'manifest' ? { W: r.L.W + 1 } : {})
    await tick()
    assert.deepEqual(r.pictures(), [], how)
    assert.equal(f.images.length, 1)
    f.arrive()
    await tick()
    await d.save(r)
    assert.equal(r.pictures().length, 1)
    r.p.onUnload()
  }
})

test('无清单撤销预留，断网可显示同站上次验过的图，锁站不读图', async () => {
  const d = device()
  await d.first()
  const a = d.open(), f = await prefetch(a, false, true)
  a.enter()
  f.requests[0].fail({ errMsg: 'offline' })
  await tick()
  assert.deepEqual(a.pictures(), d.files())
  assert.equal(a.pictures().length, 1)
  a.n.locked = true
  a.enter()
  assert.deepEqual(a.pictures(), [])
  a.p.onUnload()
  const b = d.open('survival'), g = await prefetch(b, false, true)
  b.enter()
  g.requests[0].success({ statusCode: 404 })
  await tick()
  assert.equal(b.dice.cards[4].picture, undefined)
  assert.deepEqual(d.files(), [])
  b.p.onUnload()
})

test('本机只存限额内的站图，清理最早一张，不动别的文件；写满仍用临时图', async () => {
  const d = device(), r = d.open(), f = await prefetch(r)
  d.disk.set('/user/other.png', 123)
  f.arrive()
  let first
  for (let i = 0; i < 16; i++) {
    r.n.nodeId = r.dice.seat.id = 4 + i
    r.enter()
    await tick()
    await d.save(r, i, 300 * 1024)
    if (!i) first = d.files().find(p => p !== '/user/other.png')
  }
  assert.ok(first && !d.disk.has(first))
  assert.ok(d.files().length > 1 && d.files().reduce((n,k) => n + d.disk.get(k), 0) <= 4 * 1024 * 1024)
  assert.equal(d.disk.get('/user/other.png'), 123)
  d.fs.copyFileSync = () => { throw Error('full') }
  r.n.nodeId = r.dice.seat.id = 30
  r.enter()
  await tick()
  await d.save(r, 16)
  assert.deepEqual(r.pictures(), ['tmp-16.png'])
  r.p.onUnload()
})

test('裁图损坏走图片错误事件，丢弃旧图并只补取一次；隐藏、答题后重排仍复用', async () => {
  const d = device()
  await d.first()
  const r = d.open(), f = await prefetch(r, false, true)
  r.enter()
  f.manifest()
  await tick()
  const src = r.pictures()[0]
  const name = fs.readFileSync(file, 'utf8').match(/class="dc-picture"[^>]*binderror="(\w+)"/)?.[1]
  assert.equal(typeof r.p[name], 'function')
  const error = () => r.p[name]({ currentTarget: { dataset: { src, nodeid: 4 } } })
  error()
  error()
  await tick()
  assert.equal(f.images.length, 1)
  r.p._themeHidden = true
  f.arrive()
  await tick()
  await d.save(r)
  r.p._themeHidden = false
  r.enter()
  r.p._quizLaid = { id: 4 }
  r.enter()
  r.p._quizLaid = null
  r.enter()
  error()
  await tick()
  assert.deepEqual(r.pictures(), ['tmp-0.png'])
  assert.equal(r.canvases.length, 1)
  r.p.onUnload()
})

test('已有裁图再换外观，旧外观的延迟回调不能贴错，换回也不重画', async () => {
  const d = device(), r = d.open(), f = await prefetch(r)
  f.arrive()
  r.enter()
  await tick()
  r.dice.look = 'survival'
  r.enter()
  await tick()
  await d.save(r, 0)
  assert.deepEqual(r.pictures(), [])
  await d.save(r, 1)
  assert.deepEqual(r.pictures(), ['tmp-1.png'])
  r.dice.look = 'paper'
  r.enter()
  assert.deepEqual(r.pictures(), ['tmp-0.png'])
  assert.equal(r.canvases.length, 2)
  r.p.onUnload()
})

test('断网再恢复，已有的同站裁图仍能省下底图下载', async () => {
  const d = device()
  await d.first()
  const a = d.open(), f = await prefetch(a, false, true)
  a.enter()
  f.requests[0].fail({})
  a.p.onUnload()
  const b = d.open(), g = await prefetch(b, false, true)
  b.enter()
  g.manifest()
  await tick()
  assert.deepEqual(b.pictures(), d.files())
  assert.equal(g.images.length, 0)
  b.p.onUnload()
})

test('图片请求结束但没拿到路径也收起空位', async () => {
  const r = setup(), f = await prefetch(r)
  r.enter()
  f.images[0].success({})
  f.images[0].complete?.({})
  await tick()
  assert.equal(r.dice.cards[4].picture, undefined)
  r.p.onUnload()
})

test('清单未到就离开，先贴的本机图也不留在页面上', async () => {
  const d = device()
  await d.first()
  const r = d.open(), f = await prefetch(r, false, true)
  r.enter()
  assert.deepEqual(r.pictures(), d.files())
  r.p.onUnload()
  f.manifest()
  await tick()
  assert.deepEqual(r.pictures(), [])
  assert.equal(d.files().length, 1)
})

async function cropPage(on, pr, width = 390, d = device(), flying = false) {
  const r = d.open()
  r.p._orderOpened = () => !flying
  const f = await prefetch(r, on, true)
  wx.getWindowInfo = () => ({ windowWidth: width, windowHeight: 844 })
  r.p.data.chapterFull = !flying
  f.manifest({ pr })
  await tick()
  return { ...r, ...f, d }
}

test('续玩先按清单像素倍数取站卡裁图，620 像素小图直接贴针，不再解码整张图', async () => {
  for (const [on, pr, width] of [[false, 2, 390], [true, 1.848, 320]]) {
    const r = await cropPage(on, pr, width)
    assert.equal(r.images.length, 0)
    r.enter()
    r.enter()
    await tick()
    assert.equal(r.images.length, 1)
    const h = width === 320 ? 196 : 256
    const request = r.images[0]
    const match = request.src.match(/\/base\.jpg\?x-oss-process=image\/crop,x_(\d+),y_(\d+),w_(\d+),h_(\d+)\/resize,w_620\/quality,q_85$/)
    assert.ok(match)
    const [x, y, w, high] = match.slice(1).map(Number)
    assert.ok(Math.abs(x + w / 2 - 780 * pr) <= 1)
    assert.ok(Math.abs(y + high / 2 - 650 * pr) <= 1)
    assert.ok(Math.abs(high - w * h / 620) <= 1)
    assert.ok(Math.abs(w / pr * 156543.03 * Math.cos(r.n.lat * Math.PI / 180) / 2 ** 17 - 600) < 1)
    request.success({ path: 'crop.png', width: 620, height: h })
    await tick()
    const op = r.ops.find(a => a[0] === 'drawImage')
    assert.deepEqual(op.slice(2), [0, 0, 620, h, 0, 0, 620, h])
    assert.ok(r.ops.some(a => a[0] === 'lineTo' && a[1] === 310 && a[2] === h / 2))
    await r.d.save(r)
    assert.equal(r.images.length, 1)
    assert.equal(r.canvases.length, 1)
    assert.ok(!r.p._flyLocal)
    r.p.onUnload()
    const again = await cropPage(on, pr, width, r.d)
    again.enter()
    await tick()
    assert.deepEqual(again.pictures(), r.d.files())
    assert.equal(again.images.length, 0)
    again.p.onUnload()
  }
})

test('裁图失败才回退一次原来的封顶底图，两者都失败收起，离开和锁站不回退', async () => {
  for (const how of ['recover', 'both', 'exit', 'locked', 'oversize']) {
    const r = await cropPage(false, 2)
    r.enter()
    await tick()
    assert.match(r.images[0].src, /image\/crop,/)
    if (how === 'exit') r.p.onUnload()
    if (how === 'locked') r.n.locked = true
    if (how === 'oversize') r.images[0].success({ path: 'wrong.png', width: 2700, height: 5900 })
    else r.images[0].fail()
    await tick()
    assert.equal(r.canvases.length, 0)
    if (how === 'exit' || how === 'locked') {
      assert.equal(r.images.length, 1)
      continue
    }
    assert.equal(r.images.length, 2)
    assert.equal(r.images[1].src, r.p._flyImg)
    assert.doesNotMatch(r.images[1].src, /image\/crop,/)
    if (how === 'both') {
      r.images[1].fail()
      r.enter()
      await tick()
      assert.equal(r.dice.cards[4].picture, undefined)
    } else {
      r.images[1].success({ path: 'local.jpg' })
      await tick()
      await r.d.save(r)
      assert.deepEqual(r.pictures(), ['tmp-0.png'])
      assert.equal(r.canvases.length, 1)
    }
    assert.equal(r.images.length, 2)
    r.p.onUnload()
  }
})

test('开场飞越仍预取封顶图，站卡单独裁，不把小图写给飞越', async () => {
  const r = await cropPage(true, 2, 390, device(), true)
  assert.deepEqual(r.images.map(o => o.src), [r.p._flyImg])
  r.arrive()
  r.p.data.chapterFull = true
  r.enter()
  await tick()
  assert.equal(r.images.length, 2)
  assert.match(r.images[1].src, /image\/crop,/)
  r.images[1].success({ path: 'crop.png', width: 620, height: 256 })
  await tick()
  await r.d.save(r)
  assert.equal(r.p._flyLocal, 'local.jpg')
  r.p.onUnload()
})

test('末世旧水色的裁图不能复用', async () => {
  const d = device(), r = d.open('survival'), f = await prefetch(r)
  f.arrive()
  r.enter()
  await tick()
  await d.save(r)
  r.p.onUnload()
  const index = wx.getStorageSync('cy_station_crops_v1')
  index.rows[0].key = JSON.stringify([1, 4, 110, 32, 'survival', null, false, false])
  wx.setStorageSync('cy_station_crops_v1', index)
  const again = d.open('survival'), g = await prefetch(again, false, true)
  again.enter()
  assert.deepEqual(again.pictures(), [])
  g.manifest()
  await tick()
  assert.equal(g.images.length, 1)
  again.p.onUnload()
})

test('旧清单缺像素比例时也等到确有公开站卡才取原底图', async () => {
  const r = await cropPage(false, 0)
  assert.equal(r.images.length, 0)
  r.n.locked = true
  r.enter()
  await tick()
  assert.equal(r.images.length, 0)
  r.n.locked = false
  r.enter()
  await tick()
  assert.deepEqual(r.images.map(o => o.src), [r.p._flyImg])
  r.p.onUnload()
})

test('裁图已取到但本机导出失败，不为此再下大图', async () => {
  const r = await cropPage(true, 2)
  r.enter()
  await tick()
  r.images[0].success({ path: 'crop.png', width: 620, height: 256 })
  await tick()
  r.saves[0].fail()
  await tick()
  assert.equal(r.images.length, 1)
  assert.equal(r.dice.cards[4].picture, undefined)
  r.p.onUnload()
})
