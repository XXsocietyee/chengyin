'use strict'
// z54(主管 12-22 定):交照片 / 打卡前要读位置的三处 —— 圣诞寻树拍照、漫游「地点挑战」页、据点详情「开始挑战」——
// 先用同一张「开启定位」问。没同意:不读位置、不提交;同意过(同一局 / 同一地点)不再问。服务端规则不变。
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ROOT = path.join(__dirname, '../..')
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8')
const flush = () => new Promise((r) => setImmediate(r))
const TREES = 'pages/playkit/components/carol-trees/index.js'
const POI = 'pages/play/poi-challenge/index.js'
const SCENE = 'subpackageMember/components/cy/scene-roam-poi-detail/index.js'
const HERE = { latitude: 31.2, longitude: 121.4 }

function mount(rel, data) {
  const log = { asks: [], reads: 0, posts: [], photos: 0 }, store = {}
  global.getCurrentPages = () => []
  global.wx = {
    getStorageSync: (k) => store[k], setStorageSync: (k, v) => { store[k] = v }, removeStorageSync: (k) => { delete store[k] },
    showToast() {}, hideToast() {}, vibrateShort() {}, nextTick: (f) => f(),
    showModal: (o) => log.asks.push(o),
    getLocation: (o) => { log.reads++; if (log.locFail) o.fail(log.locFail); else o.success(HERE) },
  }
  global.getApp = () => ({
    globalData: {}, getUserID: () => 7, sendRequest: (o) => log.posts.push(o),
    chooseImage: (cb) => { log.photos++; cb(['https://oss/p.jpg']) },
  })
  let def
  const kind = rel === POI ? 'Page' : 'Component', prev = global[kind]
  global[kind] = (d) => { def = d }
  try { const f = path.join(ROOT, rel); delete require.cache[f]; require(f) } finally { global[kind] = prev }
  const vm = Object.assign({}, def.methods || def, {
    data: Object.assign(JSON.parse(JSON.stringify(def.data)), data),
    setData(p) { for (const k of Object.keys(p)) { const q = k.split('.'); let t = this.data; q.slice(0, -1).forEach((x) => { t = t[x] = Object.assign({}, t[x]) }); t[q.at(-1)] = p[k] } },
    triggerEvent() {}, selectComponent: () => null,
  })
  return { vm, log, answer: (confirm) => log.asks.at(-1).success({ confirm, cancel: !confirm }) }
}
function trees(run) {
  const h = mount(TREES, { routeSessionId: run || '88', topicId: '9920001' })
  h.shoot = async () => { h.vm.openCamera(0); h.vm.onCamUploaded({ detail: { urls: ['https://oss/x.jpg'] } }); await flush() }
  h.end = () => clearTimeout(h.vm._camGuardT)
  return h
}

test('寻树:没回答不读、不交;同意后带位置提交;同一局第二张不再问,换一局再问', async () => {
  const h = trees(); await h.shoot()
  assert.equal(h.log.asks.length, 1)
  assert.deepEqual([h.log.asks[0].title, h.log.asks[0].content, h.log.asks[0].confirmText, h.log.asks[0].cancelText], ['开启定位', '用位置确认你在这一带。', '开启定位', '暂不开启'])
  assert.equal(h.log.reads, 0); assert.equal(h.log.posts.length, 0)
  h.answer(true); await flush()
  assert.equal(h.log.reads, 1)
  assert.deepEqual(h.log.posts[0].data, { routeSessionId: '88', treeIndex: 0, photo: 'https://oss/x.jpg', lat: 31.2, lng: 121.4 })
  h.end(); await h.shoot()
  assert.equal(h.log.asks.length, 1); assert.equal(h.log.posts.length, 2)
  h.end(); h.vm.data.routeSessionId = '89'; await h.shoot()
  assert.equal(h.log.asks.length, 2); assert.equal(h.log.posts.length, 2)
  h.end()
})

test('寻树:暂不开启 —— 不读、不交,照片还在,下一次再问', async () => {
  const h = trees(); await h.shoot(); h.answer(false); await flush()
  assert.equal(h.log.reads, 0); assert.equal(h.log.posts.length, 0)
  assert.equal(h.vm.data.cam.show, true); assert.equal(h.vm.data.cam.judging, false); assert.equal(h.vm.data.cam.url, 'https://oss/x.jpg')
  assert.equal(h.vm.data.cam.reason, '需要打开定位，确认是在这一带拍的', '与服务端缺位置时同一句,不加新文案')
  assert.ok(!h.vm._camGuardT, '没提交就没有超时计时')
  await h.shoot(); assert.equal(h.log.asks.length, 2); h.answer(true); await flush()
  assert.equal(h.log.posts.length, 1); h.end()
})

test('寻树:说明开着多久都不报「网络超时」;问的时候关了取景层,之后同意也不交', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const h = trees(); await h.shoot(); t.mock.timers.tick(60000)
  assert.equal(h.vm.data.cam.judging, true); assert.equal(h.vm.data.cam.reason, '')
  h.answer(true); await flush(); t.mock.timers.tick(25000)
  assert.match(h.vm.data.cam.reason, /网络超时/, '提交之后照旧 25 秒兜底')
  const c = trees('90'); await c.shoot(); c.vm.onCamClose(); c.answer(true); await flush()
  assert.equal(c.log.posts.length, 0)
})

test('寻树:同意了但手机取不到位置,照旧交给服务端判', async () => {
  const h = trees(); h.log.locFail = { errMsg: 'getLocation:fail timeout' }
  await h.shoot(); h.answer(true); await flush()
  assert.deepEqual(h.log.posts[0].data, { routeSessionId: '88', treeIndex: 0, photo: 'https://oss/x.jpg' }); h.end()
})

test('地点挑战页:暂不开启不读、不交、可再试;同意后提交,再答不再问', () => {
  const h = mount(POI, { step: 'quiz', node: { lat: 31.2, lng: 121.4, radiusM: 80, validationMethod: 3 } }); h.vm._poiId = 7
  const got = []; const done = (ok, msg) => got.push([ok, msg])
  h.vm._submit('A', done)
  assert.equal(h.log.reads, 0); assert.equal(h.log.posts.length, 0)
  h.answer(false)
  assert.deepEqual(got, [[false, '需要定位才能确认你到了这里']]); assert.equal(h.log.reads, 0); assert.equal(h.log.posts.length, 0); assert.equal(h.vm._submitting, false)
  h.vm._submit('A', done); assert.equal(h.log.asks.length, 2); h.answer(true)
  assert.equal(h.log.reads, 1); assert.equal(h.log.posts.length, 1)
  h.log.posts[0].success({ code: 500, msg: '答案不正确' })
  h.vm._submit('B', done); assert.equal(h.log.asks.length, 2); assert.equal(h.log.posts.length, 2)
})

test('地点挑战页自己有确认框宿主,不落到系统弹窗', () => {
  assert.match(read('pages/play/poi-challenge/index.wxml'), /<cy-modal-host id="cy-modal-host" \/>/)
  assert.equal(JSON.parse(read('pages/play/poi-challenge/index.json')).usingComponents['cy-modal-host'], '/components/cy/modal-host/index')
})

test('据点详情「开始挑战」:要拍照的先问再开相机;暂不开启不读、不开相机,也不叫玩家去设置', () => {
  const node = { poiId: 21, status: 1, validationMethod: 5, photoRequired: true, completed: false, needRedeem: false, lat: 31.2, lng: 121.4, radiusM: 80 }
  const h = mount(SCENE, { poiId: '21', node }); h.vm._loadedOwner = 7
  let recovery = null; h.vm._setInteractionRecovery = (kind) => { recovery = kind }
  h.vm.takeChallengePhoto(h.vm._interactionToken = 1)
  assert.equal(h.log.asks.length, 1); h.answer(false)
  assert.equal(h.log.reads, 0); assert.equal(h.log.photos, 0); assert.equal(recovery, null)
  h.vm.startInteract = () => {}
  h.vm.takeChallengePhoto(1); h.answer(true)
  assert.equal(h.log.reads, 1); assert.equal(h.log.photos, 1)
})

test('据点详情提交:暂不开启不读、不交,按钮恢复可点;同意后提交', () => {
  const node = { poiId: 21, status: 1, validationMethod: 5, completed: false, needRedeem: false, lat: 31.2, lng: 121.4, radiusM: 80 }
  const h = mount(SCENE, { poiId: '21', node }); h.vm._loadedOwner = 7
  let recovery = null; h.vm._setInteractionRecovery = (kind) => { recovery = kind }
  h.vm.completeNode('', 'https://oss/p.jpg')
  assert.equal(h.log.asks.length, 1); assert.equal(h.vm.data.completing, true)
  h.answer(false)
  assert.equal(h.log.reads, 0); assert.equal(h.log.posts.length, 0); assert.equal(h.vm.data.completing, false); assert.equal(recovery, null)
  h.vm.completeNode('', 'https://oss/p.jpg'); h.answer(true)
  assert.equal(h.log.reads, 1); assert.equal(h.log.posts.length, 1); assert.equal(h.log.posts[0].data.lat, 31.2)
})

test('三处都不再直接 wx.getLocation', () => {
  for (const f of [TREES, POI, SCENE]) assert.doesNotMatch(read(f).replace(/\/\/.*$/gm, ''), /wx\.getLocation/, f)
})
