'use strict'
// 真机 z50 Q108h + 业主 2026-12-22:跳过的站不算「本局已开局」。拒了定位(或不在起点 300-500 米内)、只跳过了首站的局,
// 后面点「开始任务」仍要过开局闸:真实定位到达,或「没开定位，按桌面完成？」选桌面完成(整局奖励封顶)。
// 服务端同口径:ShopDayProofServiceImpl.runStarted 不数纯跳过行,/api/play/nodes 下发 runStarted。
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const test = require('node:test')
const ROOT = path.join(__dirname, '../..')
const rsm = require(path.join(ROOT, 'pages/play/utils/run-start-mode.js'))
const locOnce = require(path.join(ROOT, 'pages/play/utils/play-location-once.js'))
const play = fs.readFileSync(path.join(ROOT, 'pages/play/index.js'), 'utf8')
const startLocationNeeded = /_startLocationNeeded\(\) \{\s*return !this\._freeStart\(\) && !this\._runStartedNow\(\);/

function host(nodes, over) {
  return Object.assign({
    data: { mode: 1, gpsOk: false, isPreview: false, isMock: false, nodes },
    asked: 0, _locAsked: false, _loc: null,
    _freeStart: () => false,
    _startLocationNeeded() { return !this._freeStart() && !this._runStartedNow() },   // 与 index.js 同一行(下方源码钉住)
    _isStoryGame: () => false, _startTooFar: () => '', _sessionKey: () => 't:1',
    requestPlayLocation() { this.asked++; this._locAsked = true },
  }, rsm.methods(), locOnce.methods(), over || {})
}

const st1Skipped = { nodeId: 1, lat: 31, lng: 121, done: true, completionMode: 'SKIPPED', puzzleScore: 0 }
const st2 = { nodeId: 2, lat: 31.01, lng: 121.01 }

test('index.js 的开局判据走 _runStartedNow(行数不变)', () => {
  assert.match(play, startLocationNeeded)
})

test('只跳过了首站:仍未开局,「开始任务」拦下先问定位;本地标的 skipped 也算跳过', () => {
  const h = host([st1Skipped, st2])
  assert.equal(h._runStartedNow(), false)
  assert.equal(h._startLocationNeeded(), true)
  let opened = 0
  assert.equal(h._startGate(st2, () => { opened++ }), true, '拦下:玩法没打开')
  assert.equal(h.asked, 1); assert.equal(opened, 0)
  assert.equal(host([{ nodeId: 1, lat: 31, lng: 121, done: true, skipped: true }, st2])._runStartedNow(), false)
})

test('拒过定位、只跳过首站、没码可扫:点「开始任务」问「按桌面完成?」,点「开始」才开玩法', () => {
  const modals = []
  const modalPath = require.resolve(path.join(ROOT, 'utils/modal.js'))
  const saved = require.cache[modalPath]
  require.cache[modalPath] = { id: modalPath, filename: modalPath, loaded: true, exports: { show(o) { modals.push(o) } } }
  const modPath = path.join(ROOT, 'pages/play/utils/run-start-mode.js')
  delete require.cache[modPath]
  const fresh = require(modPath)
  if (saved) require.cache[modalPath] = saved; else delete require.cache[modalPath]
  delete require.cache[modPath]
  const h = host([st1Skipped, st2], Object.assign(fresh.methods(), {
    _locAsked: true, _playLocationDeclined: true, _hasStationCodes: () => false, onArriveTap() {},
  }))
  let opened = 0
  assert.equal(h._startGate(st2, () => { opened++ }), true)
  assert.equal(modals.length, 1); assert.equal(modals[0].confirmText, '开始')
  modals[0].success({ confirm: true })
  assert.equal(opened, 1); assert.equal(h._deskStart(), true, '选了桌面完成:整局按桌面完成(奖励封顶)')
})

test('已开局的局不受影响:有一站正常完成,或服务端判已开局(先到达再跳过的站)', () => {
  const solved = host([Object.assign({}, st1Skipped, { completionMode: 'SOLVED', puzzleScore: 100 }), st2])
  assert.equal(solved._runStartedNow(), true)
  assert.equal(solved._startGate(st2, () => {}), false); assert.equal(solved.asked, 0)
  const arrivedThenSkipped = host([st1Skipped, st2])
  arrivedThenSkipped._noteRunStart({ runStarted: true })
  assert.equal(arrivedThenSkipped._runStartedNow(), true)
  assert.equal(arrivedThenSkipped._startGate(st2, () => {}), false); assert.equal(arrivedThenSkipped.asked, 0)
})

test('/nodes 的 runStarted:只认布尔;老服务端不下发 = 按本地完成站判', () => {
  const h = host([st1Skipped, st2])
  h._noteRunStart({ runStarted: 'yes' }); assert.equal(h._runStartedFact, null)
  h._noteRunStart({}); assert.equal(h._runStartedNow(), false)
  h._noteRunStart({ runStarted: false }); assert.equal(h._runStartedNow(), false)
  assert.equal(rsm.skippedOnly({ completionMode: 'skipped' }), true)
  assert.equal(rsm.skippedOnly({ completionMode: 'REVEALED' }), false)
})

test('服务端同口径:runStarted 不数纯跳过行,/nodes 下发 runStarted', () => {
  const xml = fs.readFileSync(path.join(ROOT, '../chengyinhub-system/src/main/resources/mapper/business/PlayerNodeProgressMapper.xml'), 'utf8')
  assert.match(xml, /<select id="countRunStartProof"[\s\S]*?and \(completion_mode is null or completion_mode &lt;&gt; 'SKIPPED' or arrival_source is not null\)/)
  const impl = fs.readFileSync(path.join(ROOT, '../chengyinhub-system/src/main/java/com/chengyinhub/business/service/impl/ShopDayProofServiceImpl.java'), 'utf8')
  assert.match(impl, /return playerNodeProgressMapper\.countRunStartProof\(memberId, activityId, topicId\) > 0;/)
  const q = fs.readFileSync(path.join(ROOT, '../chengyinhub-admin/src/main/java/com/chengyinhub/web/service/play/PlayNodeQueryApplication.java'), 'utf8')
  assert.match(q, /data\.put\("runStarted", runStartFacts\.runStarted\(read\.memberId, read\.progActId, read\.tId\)\);/)
})
