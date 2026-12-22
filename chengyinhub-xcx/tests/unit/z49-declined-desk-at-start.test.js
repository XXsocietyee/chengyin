'use strict'
// 真机 z49 Q107c(消失的她 · 纸本,定位点了「暂不开启」):「没开定位，按桌面完成？」原来要等玩完首站、到达时才问;
// 现在在首站开局闸(点「开始任务」)就问,点「开始」= 记下桌面完成再开玩法,之后到达不再问;「再想想」= 玩法不开。
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const test = require('node:test')
const ROOT = path.join(__dirname, '../..')

function load() {
  const modals = []
  const modalPath = require.resolve(path.join(ROOT, 'utils/modal.js'))
  const saved = require.cache[modalPath]
  require.cache[modalPath] = { id: modalPath, filename: modalPath, loaded: true, exports: { show(o) { modals.push(o) } } }
  const modPath = path.join(ROOT, 'pages/play/utils/run-start-mode.js')
  delete require.cache[modPath]
  const rsm = require(modPath)
  if (saved) require.cache[modalPath] = saved; else delete require.cache[modalPath]
  delete require.cache[modPath]
  return { rsm, modals }
}

function page(rsm, extra) {
  const arrived = []
  return Object.assign(rsm.methods(), {
    data: Object.assign({ mode: 1, isPreview: false, isMock: false, gpsOk: false, nodes: [{ nodeId: 1, done: false, lat: 30, lng: 120 }] }, rsm.data),
    setData(p) { Object.assign(this.data, p) },
    _sessionKey: () => 'k1',
    _playLocationDeclined: true,
    _hasStationCodes: () => false,
    _startModesAvailable: () => true,
    onArriveTap() { arrived.push(1) },
    arrived,
  }, extra)
}

test('开局闸就问:点「开始」记下桌面完成并接着开玩法(不是到达),之后到达不再问', () => {
  const { rsm, modals } = load()
  const p = page(rsm)
  let opened = 0
  assert.equal(p._declinedDesk(() => { opened += 1 }), true, '拦下开玩法')
  assert.equal(modals.length, 1); assert.equal(modals[0].confirmText, '开始'); assert.match(modals[0].content, /只得探索值与徽章/)
  modals[0].success({ confirm: true })
  assert.equal(opened, 1, '接着开玩法'); assert.equal(p.arrived.length, 0, '不提前到达')
  assert.equal(p._deskStart(), true)
  assert.equal(p._declinedDesk(), false, '已选桌面完成:到达时不再问')
})

test('「再想想」:玩法不开;有站点码的路线不问(照旧扫码到达)', () => {
  const { rsm, modals } = load()
  const p = page(rsm)
  let opened = 0
  p._declinedDesk(() => { opened += 1 })
  modals[0].success({ confirm: false })
  assert.equal(opened, 0); assert.equal(p._deskStart(), false)
  const scan = page(rsm, { _hasStationCodes: () => true })
  assert.equal(scan._declinedDesk(() => { opened += 1 }), false)
})

test('首站开局闸接上这一问(index.js 不改)', () => {
  const src = fs.readFileSync(path.join(ROOT, 'pages/play/utils/play-location-once.js'), 'utf8')
  assert.match(src, /if \(this\._locAsked\) return typeof this\._declinedDesk === 'function' && this\._declinedDesk\(resume\);/)
})
