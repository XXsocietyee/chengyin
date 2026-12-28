'use strict'
// r17-L07(路线图 #7,c5 性能审查 P0/P1):解码路径更新、玩法预发、前几章封顶、出发前底图临时文件、组件 pageLifetimes.hide。
require('../helpers/loaded-acts.js');
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const path = require('path')

const ROOT = path.resolve(__dirname, '../..')
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8')

/** 按小程序 setData 的路径语义落数据:a[1].b / a.b */
function applyPath(data, key, value) {
  const parts = []
  key.replace(/([^.[\]]+)|\[(\d+)\]/g, (_, name, idx) => { parts.push(name != null ? name : Number(idx)); return '' })
  let o = data
  for (let i = 0; i < parts.length - 1; i += 1) { if (o[parts[i]] == null) o[parts[i]] = typeof parts[i + 1] === 'number' ? [] : {}; o = o[parts[i]] }
  o[parts[parts.length - 1]] = value
}

test('解码:第一拍整段写乱码,之后每拍只按路径写几个字;总字节从 O(n²) 降到 O(n);切后台落定原文', () => {
  const realST = global.setTimeout, realCT = global.clearTimeout
  const pending = []
  global.setTimeout = (fn, ms) => { pending.push({ fn, ms }); return pending.length }
  global.clearTimeout = (id) => { if (pending[id - 1]) pending[id - 1].fn = null }
  try {
    const api = require('../../pages/play/utils/play-look.js').methods()
    const text = '夜城的霓虹在雨里一个字一个字地亮起来，像有人在远处慢慢地敲着键盘。'.repeat(3)
    const chars = Array.from(text).map((ch, k) => ({ k, i: k, ch, r: '0.5', dx: '1.0', dy: '1.0', w: 0 }))
    const bytes = []
    const page = Object.assign(Object.create(api), {
      data: { reducedMotion: false, readSkip: false, chapterParas: [{ text, chars }] },
      setData(patch) { bytes.push(JSON.stringify(patch).length); for (const [k, v] of Object.entries(patch)) applyPath(this.data, k, v) },
    })
    page._decodeLine(0)
    assert.ok(page.data.chapterParas[0].chars.every((c) => c.raw), '第一拍:整段乱码')
    const first = bytes[0]
    // 跑完一半
    for (let s = 0; s < chars.length / 2; s += 1) { const p = pending[pending.length - 1]; if (p && p.fn) { const f = p.fn; p.fn = null; f() } }
    const half = Math.floor(chars.length / 2)
    assert.deepEqual(page.data.chapterParas[0].chars.slice(0, half).map((c) => c.ch).join(''), Array.from(text).slice(0, half).join(''), '前一半已还原')
    assert.ok(page.data.chapterParas[0].chars.slice(0, half).every((c) => c.raw === false))
    const later = bytes.slice(1)
    assert.ok(later.every((b) => b < 400), '之后每拍只写几个路径:' + Math.max(...later) + 'B')
    assert.ok(later.every((b) => b < first / 10), '每拍远小于整段')
    // 切后台:落定全文、不再有计时
    page.onHide = undefined
    assert.equal(page._settleDecode(), 1)
    assert.equal(page.data.chapterParas[0].chars.map((c) => c.ch).join(''), text)
    assert.ok(page.data.chapterParas[0].chars.every((c) => !c.raw))
    assert.deepEqual(page._decodeTimers, {})
    assert.deepEqual(page._decodeReal, {}, '原文副本落定后释放')
    // 段被换掉:路径写不落到新段上
    page._decodeLine(0)
    page.data.chapterParas = [{ text: '另一段', chars: [{ ch: '另' }, { ch: '一' }, { ch: '段' }] }]
    const n = bytes.length
    const p = pending[pending.length - 1]; p.fn()
    assert.equal(bytes.length, n, '段变了就停手')
  } finally { global.setTimeout = realST; global.clearTimeout = realCT }
  const js = read('pages/play/index.js')
  assert.match(js, /onHide\(\) \{[\s\S]{0,1500}this\._settleDecode\(\);/, 'onHide 落定解码')
})

function loadAdvancedGame() {
  const file = require.resolve('../../pages/play/components/advanced-game/index.js')
  let def
  const pc = global.Component, pa = global.getApp
  global.Component = (o) => { def = o }
  global.getApp = () => ({ sendRequest() {}, getUserID: () => 7 })
  delete require.cache[file]
  require(file)
  global.Component = pc; global.getApp = pa
  return def
}

function makeGame(def) {
  const storage = new Map()
  global.wx = { getStorageSync: (k) => storage.get(k), setStorageSync: (k, v) => storage.set(k, v), removeStorageSync: (k) => storage.delete(k) }
  const g = {
    properties: {},
    data: Object.assign(JSON.parse(JSON.stringify(def.data)), { activityId: 3, topicId: 5, node: { nodeId: 7, hasAdvanced: true } }),
    setData(u, cb) { Object.assign(this.data, u); if (cb) cb() },
    triggerEvent() {}, syncTimer() {}, stopTimer() {}, loadLeaderboard() {},
  }
  Object.assign(g, def.methods)
  g.calls = []
  g.hydrated = []
  g.hydrate = function (s) { this.hydrated.push(s); this.data.state = s }
  g.storage = storage
  return g
}

test('预发开局:到站 / 进一屏时先发 /advanced/start,开局直接用成功回包;计时玩法、待确认原请求、预览不预发;失败照常重发', async () => {
  const def = loadAdvancedGame()
  // 1) 成功预发 → start() 不再发第二次
  let g = makeGame(def)
  g.request = function (url, method, data) { this.calls.push({ url, data }); return Promise.resolve({ code: 200, data: { sessionId: 11, nodeId: 7, version: 0, config: {} } }) }
  assert.equal(g.prefetch(g.data.node), true)
  assert.equal(g.prefetch(g.data.node), true, '同一站重复触发不重发')
  assert.equal(g.calls.length, 1)
  assert.equal(g.calls[0].url, '/api/play/advanced/start')
  assert.deepEqual([g.calls[0].data.activityId, g.calls[0].data.topicId, g.calls[0].data.nodeId].map(String), ['3', '5', '7'])
  g.start()
  await new Promise(setImmediate); await new Promise(setImmediate)
  assert.equal(g.calls.length, 1, '开局用预发结果,不再请求')
  assert.equal(g.hydrated[0].sessionId, 11)
  assert.equal(g._prefetch, null, '只用一次')

  // 2) 预发失败 → start() 自己再发
  g = makeGame(def)
  let n = 0
  g.request = function (url) { this.calls.push({ url }); n += 1; return n === 1 ? Promise.reject(new Error('network')) : Promise.resolve({ code: 200, data: { sessionId: 12, nodeId: 7, version: 0, config: {} } }) }
  g.prefetch(g.data.node)
  g.start()
  await new Promise(setImmediate); await new Promise(setImmediate); await new Promise(setImmediate)
  assert.equal(g.calls.length, 2)
  assert.equal(g.hydrated[0].sessionId, 12)

  // 3) 不预发的情况
  g = makeGame(def)
  g.request = () => assert.fail('不该请求')
  assert.equal(g.prefetch({ nodeId: 7, hasAdvanced: true, advancedConfig: { timer: { enabled: true, durationSeconds: 60 } } }), false, '计时玩法开局即起表')
  assert.equal(g.prefetch({ nodeId: 7, hasAdvanced: true, done: true }), false)
  assert.equal(g.prefetch({ nodeId: 7 }), false, '没有玩法')
  g.storage.set('advanced-original:7:5:3:7', { lockedAt: Date.now() })
  assert.equal(g.prefetch({ nodeId: 7, hasAdvanced: true }), false, '有待确认的原请求')
  g.data.preview = true
  assert.equal(g.prefetch({ nodeId: 8, hasAdvanced: true }), false)

  // 4) 过期 / 换站作废
  g = makeGame(def)
  g.request = () => Promise.resolve({ code: 200, data: {} })
  g.prefetch({ nodeId: 9, hasAdvanced: true })
  assert.equal(g.takePrefetch({ nodeId: 7 }), null, '不是这一站')
  g.prefetch({ nodeId: 7, hasAdvanced: true }); g._prefetch.at -= 46000
  assert.equal(g.takePrefetch({ nodeId: 7 }), null, '过期')

  const js = read('pages/play/index.js')
  assert.match(js, /that\.onComplete\(nodeId, r\.data\);\n\s*that\._prefetchKit\(nodeId\);/, '到站成功即预发')
  assert.match(js, /list\[i\]\.top < box\.bottom \+ box\.height[^\n]*\n\s*if \(soonGame\) that\._prefetchKit\(soonGame\.nodeId\);/, '玩法行进下方一屏内预发')
})

test('前几章封顶:只完整铺最近 2 章,更早的只留章名 +「已完成 · 点开回看」,点开 / 从目录跳回才铺', () => {
  const trail = require.resolve('../../pages/play/utils/chapter-trail.js')
  const sc = require.resolve('../../pages/play/utils/story-continuous.js')
  const saved = require.cache[trail]
  require(trail)
  const real = require.cache[trail].exports
  require.cache[trail].exports = Object.assign({}, real, { chapterReadState: () => 'completed' })
  delete require.cache[sc]
  try {
    const S = require(sc)
    const card = (id) => ({ id, title: '第' + id + '章', meta: '第 ' + id + ' 章', blocks: [{ type: 'text', content: '第' + id + '章的正文' }, { type: 'image', url: 'https://www.chengyinhub.com/prod-api/profile/x' + id + '.jpg' }] })
    const cards = [card(1), card(2), card(3), card(4), card(5)]
    const v = S.priorView(cards, 5, [], {})
    assert.deepEqual(v.map((c) => c.id), ['1', '2', '3', '4'], '章名行都在(目录跳转锚点不丢)')
    assert.deepEqual(v.map((c) => c.items.length), [0, 0, 2, 2], '只有最近 2 章带正文和图')
    assert.deepEqual(v.map((c) => c.fold || 0), [2, 2, 0, 0])
    const o = S.priorView(cards, 5, [], { open: { 1: 1 } })
    assert.equal(o[0].items.length, 2, '点开的章铺开')
    assert.equal(o[1].items.length, 0)

    // 页面:点「点开回看」/ 目录跳回收起的章 → 铺开
    const page = Object.assign(Object.create(S.methods), {
      data: { chapter: { id: 5 }, chapterCards: cards, nodes: [], chapterPrior: [], chapterFull: true, isPreview: false },
      _runSessionScope: () => null,
      setData(p, cb) { Object.assign(this.data, p); if (cb) cb() },
      _landAt() {},
    })
    page._syncPrior(false)
    assert.equal(page.data.chapterPrior[0].items.length, 0)
    page.onPriorUnfold({ currentTarget: { dataset: { id: '1' } } })
    assert.equal(page.data.chapterPrior[0].items.length, 2)
    assert.equal(page._scrollToChapter({ id: 2 }), true)
    assert.equal(page.data.chapterPrior[1].items.length, 2, '目录跳回收起的章先铺开')
  } finally {
    require.cache[trail].exports = real
    delete require.cache[sc]
    if (!saved) delete require.cache[trail]
  }
  const wxml = read('pages/play/index.wxml')
  assert.match(wxml, /<view wx:if="\{\{c\.fold\}\}" class="chprior__fold" data-id="\{\{c\.id\}\}" catchtap="onPriorUnfold" hover-class="cy-pressed" hover-stay-time="80" aria-role="button"/)
})

test('自检(评审):前几章里还有没完成的站 → 永不收起,不把那一站藏在「已完成 · 点开回看」后面', () => {
  const trail = require.resolve('../../pages/play/utils/chapter-trail.js')
  const sc = require.resolve('../../pages/play/utils/story-continuous.js')
  const saved = require.cache[trail]
  require(trail)
  const real = require.cache[trail].exports
  // 模拟章节被判「已完成」(例如开场章 complete=true / 服务端口径)但块流里仍有没完成的站
  require.cache[trail].exports = Object.assign({}, real, { chapterReadState: () => 'completed' })
  delete require.cache[sc]
  try {
    const S = require(sc)
    const card = (id, extra) => ({ id, title: '第' + id + '章', meta: '', blocks: [{ type: 'text', content: '正文' + id }].concat(extra || []) })
    const nodes = [
      { nodeId: 11, chapterId: 1, done: false, name: '一站' },
      { nodeId: 21, chapterId: 2, done: true, name: '二站' },
      { nodeId: 41, chapterId: 4, done: true, name: '四站' },
    ]
    const cards = [
      card(1, [{ type: 'node', nodeId: 11 }]),   // 块流里的站没完成
      card(2, [{ type: 'node', nodeId: 21 }]),   // 全部完成 → 可以收起
      card(3, [{ type: 'node', nodeId: 99 }]),   // 块流里的站在节点 / 历史里都查不到 → 从严算没完成
      card(4, [{ type: 'node', nodeId: 41 }]),
      card(5, []),
      card(6, []),
    ]
    const v = S.priorView(cards, 6, nodes, {})
    const byId = Object.fromEntries(v.map((c) => [c.id, c]))
    assert.ok(!byId['1'].fold && byId['1'].items.length > 0, '第 1 章有没完成的站:不收起')
    assert.equal(byId['2'].fold, 2, '第 2 章全部完成:照常收起')
    assert.ok(!byId['3'].fold, '第 3 章的站查不到:不收起')
    assert.ok(!byId['4'].fold && !byId['5'].fold, '最近 2 章本来就铺开')

    // 历史里完成的站也算完成(换局后 nodes 里没有,history 里有)
    assert.equal(S.hasUnfinishedStop(card(7, [{ type: 'node', nodeId: 71 }]), [], [{ nodeId: 71, done: true }]), false)
    // 本局节点里归这一章、但块流没列出的站没完成 → 也不收起
    assert.equal(S.hasUnfinishedStop(card(8, []), [{ nodeId: 81, chapterId: 8, done: false }], []), true)
    assert.equal(S.hasUnfinishedStop(card(9, [{ type: 'node', nodeId: 91 }]), [{ nodeId: 91, chapterId: 9, done: true }], []), false)
  } finally {
    require.cache[trail].exports = real
    delete require.cache[sc]
    if (!saved) delete require.cache[trail]
  }
})

test('出发前底图:导成临时文件,data 里只放路径;导出失败退回 dataURL;画布都缩 0', () => {
  const pwPath = require.resolve('../../pages/play/utils/proto-world.js')
  const flyPath = require.resolve('../../pages/play/utils/play-fly.js')
  require(pwPath)
  const realPW = require.cache[pwPath].exports
  let freed = 0
  require.cache[pwPath].exports = Object.assign({}, realPW, { handles: () => true, create: () => ({ weather: '' }), backdrop: () => true, draw() {}, free() { freed += 1 } })
  delete require.cache[flyPath]
  const realWx = global.wx, realST = global.setTimeout
  const run = (exportOk) => {
    const made = []
    const ctx = new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true })
    global.wx = {
      getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844 }),
      createOffscreenCanvas: (o) => { const cv = { width: o.width, height: o.height, getContext: () => ctx, toDataURL: () => 'data:image/jpeg;base64,' + 'A'.repeat(200000) }; made.push(cv); return cv },
      canvasToTempFilePath: (o) => (exportOk ? o.success({ tempFilePath: 'wxfile://tmp/brief.jpg' }) : o.fail({ errMsg: 'canvasToTempFilePath:fail' })),
    }
    global.setTimeout = (fn) => { fn(); return 1 }
    const { methods } = require(flyPath)
    const m = typeof methods === 'function' ? methods() : methods
    const page = Object.assign(Object.create(m), { _look: { style: 'STARDUST' }, data: { storyIntro: { show: true } }, setData(p) { Object.assign(this.data, p) } })
    page._briefBg()
    return { page, made }
  }
  try {
    let r = run(true)
    assert.equal(r.page.data['storyIntro.bg'], 'wxfile://tmp/brief.jpg', '只放临时文件路径')
    assert.equal(r.made[0].width, 0, '导完缩 0')
    r = run(false)
    assert.match(r.page.data['storyIntro.bg'], /^data:image\/jpeg/, '导出失败退回 dataURL')
    assert.equal(r.made[0].width, 0)
    assert.equal(freed, 2)
  } finally {
    global.wx = realWx; global.setTimeout = realST
    require.cache[pwPath].exports = realPW
    delete require.cache[flyPath]
  }
})

function loadComp(rel) {
  const file = require.resolve('../../pages/playkit/components/' + rel + '/index.js')
  let def
  const pc = global.Component, pa = global.getApp, pw = global.wx
  global.Component = (o) => { def = o }
  const pb = global.Behavior; global.Behavior = (b) => b
  global.getApp = () => ({ globalData: {} })
  global.wx = Object.assign({ getStorageSync: () => '', getWindowInfo: () => ({}), getSystemInfoSync: () => ({}) }, pw || {})
  delete require.cache[file]
  try { require(file) } finally { global.Component = pc; global.getApp = pa; global.wx = pw; global.Behavior = pb }
  return def
}
function inst(def, data) {
  const o = { data: Object.assign({}, def.data, data || {}), setData(p, cb) { Object.assign(this.data, p); if (cb) cb() }, triggerEvent() {}, selectComponent: () => null }
  return Object.assign(o, def.methods)
}

test('组件 pageLifetimes:切后台停计时 / 画布循环 / 陀螺仪,回前台接上', () => {
  const realSI = global.setInterval, realCI = global.clearInterval, realST = global.setTimeout, realCT = global.clearTimeout
  const live = new Set(); let seq = 0
  global.setInterval = () => { seq += 1; live.add(seq); return seq }
  global.clearInterval = (id) => live.delete(id)
  global.setTimeout = () => { seq += 1; live.add(seq); return seq }
  global.clearTimeout = (id) => live.delete(id)
  const realWx = global.wx
  try {
    // 倒计时:后台不跑,回来先对时
    let def = loadComp('playkit-countdown')
    let c = inst(def, { seconds: 60, running: true, left: 60 })
    c._t0 = Date.now(); c._timer = global.setInterval()
    def.pageLifetimes.hide.call(c)
    assert.equal(c._timer, null); assert.equal(live.size, 0)
    let ticks = 0; c._tick = function () { ticks += 1 }
    def.pageLifetimes.show.call(c)
    assert.equal(ticks, 1, '回前台先对一次时'); assert.ok(c._timer)
    // 没在走:show 不起计时
    c = inst(def, { running: false }); def.pageLifetimes.hide.call(c); def.pageLifetimes.show.call(c); assert.ok(!c._timer)

    // 边走边听胶囊:后台不取水位
    live.clear()
    def = loadComp('walk-player')
    c = inst(def, { playing: true }); c._live = true; c._poll = global.setInterval()
    def.pageLifetimes.hide.call(c)
    assert.equal(c._poll, 0); assert.equal(live.size, 0)
    let gauged = 0; c._gauge = () => { gauged += 1 }
    def.pageLifetimes.show.call(c); assert.equal(gauged, 1)

    // 勋章屏:途中切后台直接落定
    def = loadComp('medal-screen')
    c = inst(def, { show: true, stats: [{ v: 12 }] }); c._countTimer = global.setInterval()
    def.pageLifetimes.hide.call(c)
    assert.equal(c.data.on, true); assert.deepEqual(c.data.shown, ['12'])

    // 章节门:空闲帧计时与陀螺仪
    let stopped = 0, started = 0
    global.wx = { stopDeviceMotionListening() { stopped += 1 }, startDeviceMotionListening() { started += 1 }, offDeviceMotionChange() {}, onDeviceMotionChange() {} }
    def = loadComp('chapter-flip')
    c = inst(def, { reducedMotion: false }); c._cv = { requestAnimationFrame: () => 99, cancelAnimationFrame() {} }
    c._slowT = global.setTimeout(); c._tiltOn = true; c._onTilt = () => {}
    let loops = 0; c._loop = () => { loops += 1 }
    def.pageLifetimes.hide.call(c)
    assert.equal(c._slowT, 0); assert.equal(c._tiltOn, false); assert.equal(stopped, 1)
    def.pageLifetimes.show.call(c)
    assert.equal(loops, 1, '主循环接上'); assert.equal(started, 1, '陀螺仪接上')

    // 圣诞收尾的雪:后台停,回来接着下
    def = loadComp('xmas-finale')
    c = inst(def, {}); let snow = 0; c._snowLoop = () => { snow += 1 }
    def.pageLifetimes.hide.call(c); assert.equal(c._snowHidden, true)
    c._snowParked = true
    def.pageLifetimes.show.call(c); assert.equal(snow, 1)
  } finally {
    global.setInterval = realSI; global.clearInterval = realCI; global.setTimeout = realST; global.clearTimeout = realCT; global.wx = realWx
  }
})
