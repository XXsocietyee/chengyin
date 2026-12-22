'use strict'
// r17-L07(路线图 #7,c5 性能审查 P0/P1):解码路径更新、玩法预发、前几章封顶、出发前底图临时文件、组件 pageLifetimes.hide。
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
