'use strict'
/* 2026-12-17 圣诞颂歌点击评审 B(拾得 → 结尾)修复:
 *   阻断 —— pages/play 从没 setData routeSessionId,上海寻树一直走本机放行、服务端一棵没记;
 *   次要 —— 寻树只许现场拍、空串 _err 当网络失败、通关后丢弃说清、旧局(无排程)不 15 秒重试也不留「稍后重试」入口、
 *           结尾 /items 读失败给重试不跳金字、保存图区分画图 / 权限、给陌生人的话没公开时用中性文案。 */
const assert = require('node:assert/strict')
const test = require('node:test')
const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.resolve(__dirname, '../..')
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8')

const toasts = []
const storage = {}
const calls = []
let reply = () => ({ code: 200, data: {} })
global.wx = {
  showToast: (o) => toasts.push(o.title),
  hideToast() {},
  vibrateShort() {},
  getStorageSync: (k) => storage[k],
  setStorageSync: (k, v) => { storage[k] = v },
  showModal: (o) => o.success({ confirm: true }),   // z54:同意用位置
  getLocation: (o) => o.fail({ errMsg: 'getLocation:fail timeout' }),
  chooseMedia: (o) => calls.push({ chooseMedia: o }),
}
global.getApp = () => ({
  globalData: {},
  sendRequest(o) {
    calls.push({ url: o.url, data: o.data })
    const r = reply(o)
    if (r === 'fail') o.fail({}); else o.success(r)
  },
  chooseImage(cb, n, opts) { calls.push({ chooseImage: opts }) },
})

global.Behavior = global.Behavior || ((b) => b)
function load(rel) {
  const saved = global.Component
  let def
  global.Component = (d) => { def = d }
  try { require('../../' + rel) } finally { global.Component = saved }
  return def
}
function make(def, data) {
  const c = Object.assign({}, def.methods, {
    data: Object.assign(JSON.parse(JSON.stringify(def.data || {})), data),
    setData(d) {
      Object.keys(d).forEach((k) => {
        if (k.indexOf('.') > 0) { const [a, b] = k.split('.'); this.data[a] = Object.assign({}, this.data[a], { [b]: d[k] }) } else this.data[k] = d[k]
      })
    },
    triggerEvent(name, detail) { (this.events = this.events || []).push([name, detail]) },
  })
  return c
}
const flush = () => new Promise((r) => setImmediate(r))
const reset = () => { toasts.length = 0; calls.length = 0; Object.keys(storage).forEach((k) => delete storage[k]) }

const TREES = load('pages/playkit/components/carol-trees/index.js')
const END = load('pages/playkit/components/carol-end/index.js')
const PICK = load('pages/playkit/components/carol-pick/index.js')
const CAM = load('pages/playkit/components/playkit-photocheck/index.js')

test('阻断:pages/play 在每处绑定 / 换局时同步 data.routeSessionId,两处 cy-carol-trees 才拿得到局号', () => {
  const js = read('pages/play/index.js')
  const binds = js.split('\n').filter((l) => /_routeState = routeState;/.test(l)).length
  assert.equal(binds, 4)
  assert.equal((js.match(/routeSessionId: routeState\.sessionId/g) || []).length, 4)
  // data 里从没有别的 routeSessionId 用法,不会撞键
  assert.doesNotMatch(js, /this\.data\.routeSessionId|d\.routeSessionId/)
  assert.match(read('pages/play/index.wxml'), /<cy-carol-trees wx:if="\{\{carol\}\}" id="carolTrees"[^>]*route-session-id="\{\{routeSessionId\}\}" preview="\{\{isPreview \|\| isMock\}\}"/)
  assert.match(read('pages/play/theme-backpack.wxml'), /route-session-id="\{\{routeSessionId\}\}"/)
})

test('阻断:正式局没有局号不再本机放行,说清还没连上;有局号走 /tree-verify', async () => {
  reset()
  const c = make(TREES, { routeSessionId: null, topicId: '9920001', cam: { show: true, idx: 2 } })
  c.onCamUploaded({ detail: { urls: ['https://oss/x.jpg'] } })
  assert.notEqual(c.data.cam.passed, true)
  assert.equal(c.data.cam.reason, '这一局还没连上，稍后再试')
  assert.equal(storage.cy_carol_trees_v1, undefined)
  assert.equal(calls.length, 0)

  reset()
  reply = () => ({ code: 200, data: { pass: true, treeIndex: 2 } })
  const r = make(TREES, { routeSessionId: '88', topicId: '9920001', cam: { show: true, idx: 2 } })
  r._refresh = () => {}
  r.onCamUploaded({ detail: { urls: ['https://oss/x.jpg'] } })
  await flush()
  clearTimeout(r._camGuardT)
  assert.deepEqual(calls[0], { url: '/api/xmas-card/tree-verify', data: { routeSessionId: '88', treeIndex: 2, photo: 'https://oss/x.jpg' } })
  assert.equal(r.data.cam.passed, true)
})

test('试玩 / 演示(preview)没有局号仍本机放行', () => {
  reset()
  const c = make(TREES, { routeSessionId: null, preview: true, topicId: '9920001', cam: { show: true, idx: 1 } })
  c._refresh = () => {}
  c.onCamUploaded({ detail: { urls: ['https://oss/x.jpg'] } })
  assert.equal(c.data.cam.passed, true)
})

test('网络失败回 { _err: "" }:提示网络,不说「不太像那 5 棵」', async () => {
  reset()
  reply = () => 'fail'
  const c = make(TREES, { routeSessionId: '88', topicId: '9920001', cam: { show: true, idx: 1 } })
  c.onCamUploaded({ detail: { urls: ['https://oss/x.jpg'] } })
  await flush()
  clearTimeout(c._camGuardT)
  assert.equal(c.data.cam.reason, '网络开小差了，请稍后再试')
  assert.notEqual(c.data.cam.passed, true)
})

test('寻树只许现场拍:详情里「拍这棵」开组件取景层(camera-only),背包里交给页面开相机;正式局无局号不判', () => {
  reset()
  assert.match(read('pages/playkit/components/carol-trees/index.wxml'), /upload-direct camera-only/)
  const c = make(TREES, { routeSessionId: '88', topicId: '9920001' })
  c._refresh()
  assert.equal(c.data.trees[2].look, '', '2026-12-18:任意圣诞树都算,不描述指定的树')
  c.onPickTree({ currentTarget: { dataset: { id: 'sh-t1', idx: 1 } } })
  assert.equal(c.data.pick, 0)
  assert.equal(calls.length, 0, '点树只看详情,不开相机')
  c.onTreeShoot()
  assert.equal(c.data.cam.show, true)
  assert.equal(c.data.cam.idx, 0, '任意圣诞树:服务端放到下一个空格')
  const n = make(TREES, { routeSessionId: null, topicId: '9920001' })
  n.openCamera(1)
  n.onCamUploaded({ detail: { urls: ['https://x/a.jpg'] } })
  assert.equal(n.data.cam.passed, false)
  assert.equal(n.data.cam.reason, '这一局还没连上，稍后再试')
  assert.equal(n.data.cam.tries, 1, '取景层 tries>0 才摆「还差一点」与理由,判一次记一次')
  assert.match(read('pages/playkit/components/carol-trees/index.wxml'), /tries="\{\{cam\.tries\}\}" last-reason="\{\{cam\.reason\}\}"/)
})

test('相机卡 cameraOnly:「从相册选」藏掉、点了也不开相册;其余拍照站不受影响', () => {
  reset()
  const c = make(CAM, { cameraOnly: true })
  c.onPickAlbum()
  assert.equal(calls.length, 0)
  c.onMore()
  assert.notEqual(c.data.moreShow, true)
  reset()
  const d = make(CAM, {})
  d.onPickAlbum()
  assert.deepEqual(calls[0].chooseMedia.sourceType, ['album'])
  assert.match(read('pages/playkit/components/playkit-photocheck/index.wxml'), /wx:elif="\{\{!cameraOnly && !judging && !busy && !resubmit\}\}" bindtap="onPickAlbum"/)
})

test('开局弹窗「已看过」与 xmas-play 读的是同一个键(topicId),有了局号也不会每次进页都弹', () => {
  reset()
  const c = make(TREES, { routeSessionId: '88', topicId: '9920001' })
  c._dismiss()
  assert.ok(storage.cy_carol_trees_seen_v1['9920001'])
  assert.match(read('pages/playkit/utils/xmas-play-acts.js'), /seen\[String\(d\.topicId \|\| 'sh'\)\]/)
})

test('通关后背包丢弃被拒:说出服务端原话;网络失败不重复弹', async () => {
  reset()
  reply = () => ({ code: 500, msg: '这一局已经结束了' })
  const c = make(PICK, {})
  c._run = '88'
  c._res = { items: [{ id: 'tile', name: '瓷砖', kind: 'keep' }] }
  assert.equal(await c.drop('tile'), false)
  assert.deepEqual(toasts, ['这一局已经结束了'])
  reset()
  reply = () => 'fail'
  assert.equal(await c.drop('tile'), false)
  assert.deepEqual(toasts, ['网络不好，稍后再试'])
})

test('旧局(/items 回 plan=null):不排钥匙,不发 /item,不起 15 秒重试', () => {
  reset()
  const c = make(PICK, {})
  c._run = '88'
  c._res = { plan: null, items: [{ id: 'key', kind: 'key' }], found: [] }
  c._queue = []
  c._onCtx({ run: '88', fin: true, walked: 3000 })
  assert.deepEqual(c._queue, [])
  assert.equal(calls.length, 0)
  assert.equal(c._rt, undefined)
})

const INFO = { routeSessionId: '88', runKey: '9920002:88', topicId: '9920002', photos: [] }

test('结尾 /items 两次读失败且没有六格:停在「重试」,不跳金字、不记 cy_carol_end_v1;重试成功接着走', async () => {
  reset()
  let fail = true
  reply = (o) => (o.url === '/api/xmas-card/items' && fail ? 'fail' : o.url === '/api/xmas-card/items'
    ? { code: 200, data: { plan: { picks: [] }, items: [{ id: 'tile', name: 't' }], found: [{ id: 'tile' }], bag: [] } } : { code: 200, data: {} })
  const c = make(END, { info: INFO })
  c._start(INFO)
  await flush(); await flush()
  assert.equal(c.data.loadFail, true)
  assert.notEqual(c.data.pg, 'gold')
  assert.equal(storage.cy_carol_end_v1, undefined)
  assert.equal(calls.filter((x) => x.url === '/api/xmas-card/items').length, 2)
  fail = false
  c.next()
  await flush()
  assert.equal(c.data.loadFail, false)
  assert.equal(c.data.shelf.length, 1)
  c._clear()
  assert.match(read('pages/playkit/components/carol-end/index.wxml'), /loadFail \? '重试' : '正在整理…'/)
})

test('旧局(无排程)重进摘要:收起「圣诞礼物」入口;点开也不提示「稍后重试」', async () => {
  reset()
  reply = () => ({ code: 200, data: { plan: null } })
  storage.cy_carol_end_v1 = { '9920002:88': 1 }
  const c = make(END, { info: INFO })
  c._start(INFO)
  await flush()
  assert.equal(c.data.pg, 'summary')
  assert.equal(c.data.noGift, true)
  const d = make(END, { info: INFO, pg: 'summary' })
  d.openGift()
  await flush()
  assert.equal(d.data.noGift, true)
  assert.deepEqual(toasts, [])
  assert.match(read('pages/playkit/components/carol-end/index.wxml'), /wx:if="\{\{!noGift\}\}" class="ce-gift/)
})

test('保存图:画图失败说「图片没载完」;相册权限被拒走去设置引导', async () => {
  reset()
  const c = make(END, { locked: false })
  c._image = () => Promise.reject(new Error('item image'))
  c.share()
  await flush(); await flush()
  assert.deepEqual(toasts, ['图片没载完，稍后再试'])
  reset()
  let modal = null
  global.wx.showModal = (o) => { modal = o }
  global.wx.saveImageToPhotosAlbum = (o) => o.fail({ errMsg: 'saveImageToPhotosAlbum:fail auth deny' })
  c._image = () => Promise.resolve('/tmp/a.jpg')
  c.share()
  await flush(); await flush(); await flush()
  assert.deepEqual(toasts, [])
  assert.equal(modal && modal.confirmText, '去设置')   // 引导走 utils/modal.js(无宿主时回落 wx.showModal)
})

test('给陌生人的话没公开(public:false):中性文案「收好了」,不说放到树下', async () => {
  reset()
  reply = () => ({ code: 200, data: { public: false } })
  const c = make(END, { info: INFO, text: '你好', to: 'other' })
  c._toShare = () => {}
  c.send()
  await flush()
  assert.deepEqual(toasts, ['收好了'])
  reset()
  reply = () => ({ code: 200, data: { public: true } })
  c.send()
  await flush()
  assert.deepEqual(toasts, ['放到树下了'])
})

test('z54 业主 Q110j:圣诞颂歌收尾每一页胶囊那一行都有 ‹,点它 = 安卓返回(流程中退一页,第一页 / 小结 / 圣诞快乐 / 票根上离开)', () => {
  const w = read('pages/playkit/components/carol-end/index.wxml')
  assert.match(w, /<view wx:if="\{\{!view\}\}" class="ce-back ce-nudge" style="top:\{\{navTop\}\}px" bindtap="back" aria-role="button" aria-label="返回"/)
  assert.match(w, /<cy-back-guard show="\{\{pg !== 'items' && pg !== 'summary' && pg !== 'gold' && pg !== 'ticket' && !view\}\}" bind:back="back" \/>/)
  assert.match(read('pages/playkit/components/xmas-finale/index.wxml'), /<cy-carol-end [^>]*bind:back="goBack" \/>/)
  const steps = []
  const go = ({ at, pg }) => { const c = make(END, { pg }); c._at = at; c._go = (at) => steps.push(at); c.back(); return c }
  go({ at: 2, pg: 'message' }); assert.deepEqual(steps, [1])
  for (const pg of ['items', 'summary', 'gold', 'ticket']) {
    const c = go({ at: pg === 'items' ? 0 : 3, pg })
    assert.deepEqual(c.events, [['back', undefined]], pg + ' 上离开')
  }
  assert.deepEqual(steps, [1])
})
