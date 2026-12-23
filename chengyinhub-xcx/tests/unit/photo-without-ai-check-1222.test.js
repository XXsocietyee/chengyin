/* backend-1222 P4:这一站不跑 AI 审图时服务端下发 photoCheck.agreementRequired=false,照片只记下(verdict=RECORDED)。
 *  小程序把这一站当只记录站(recordOnly):不问照片模型处理单独同意、提交 SUBMIT_PHOTO_RECORD、屏上只说「已记录」,
 *  不说审核通过。字段缺失或为 true(老服务端 / 审图开着)时与今天逐字相同。 */
const { test, beforeEach } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.resolve(__dirname, '../..')
const { pickPlayKit, photoSubmitAction } = require(path.join(ROOT, 'pages/play/utils/playkit-view.js'))

function kitOf(seg) {
  return pickPlayKit({ sessionId: 's1', version: 1, playKit: { photoCheck: Object.assign({ title: '拍一张', requirement: '拍到招牌' }, seg) } },
    new Date(2026, 11, 22, 12))
}

test('agreementRequired=false 的审核站按只记录站搬运;缺失或 true 照旧是审核站', () => {
  assert.equal(kitOf({}).recordOnly, false)
  assert.equal(kitOf({ agreementRequired: true }).recordOnly, false)
  assert.equal(kitOf({ agreementRequired: false }).recordOnly, true)
  assert.equal(kitOf({ mode: 'RECORD' }).recordOnly, true)
  assert.equal(kitOf({ mode: 'CARD', agreementRequired: false }).mode, 'CARD', '作者配置原样搬,不改 mode')
  assert.equal(photoSubmitAction(kitOf({ agreementRequired: false })), 'SUBMIT_PHOTO_RECORD')
  assert.equal(photoSubmitAction(kitOf({})), 'SUBMIT_PHOTO_CHECK')
  assert.equal(photoSubmitAction(kitOf({ agreementRequired: true })), 'SUBMIT_PHOTO_CHECK')
})

function loadComponent() {
  const abs = path.join(ROOT, 'pages/playkit/components/playkit-photocheck/index.js')
  const prev = [global.Component, global.Behavior]
  let captured = null
  global.Component = (o) => { captured = o }
  global.Behavior = (c) => c
  try { delete require.cache[require.resolve(abs)]; require(abs) } finally { [global.Component, global.Behavior] = prev }
  return captured
}

function screenOf(kit) {
  const component = loadComponent()
  const inst = { data: Object.assign({}, component.data, { recordOnly: kit.recordOnly, textConfirmed: kit.textConfirmed }),
    setData(p) { Object.assign(this.data, p) } }
  for (const [name, fn] of Object.entries(component.methods || {})) if (typeof fn === 'function') inst[name] = fn.bind(inst)
  inst.replayMotion = () => {}
  component.observers['show, tries, maxTries, passed, flagged, degraded, fallback, lastReason'].call(inst, true,
    kit.tries, kit.maxTries, kit.passed, kit.flagged, kit.degraded, kit.fallback, kit.lastReason)
  for (const key of Object.keys(component.observers).filter(k => /photoVerified/.test(k))) {
    const values = { show: true, passed: kit.passed, photoVerified: kit.photoVerified, rewardCeiling: kit.rewardCeiling }
    component.observers[key].apply(inst, key.split(',').map(s => values[s.trim()]))
  }
  return inst.data
}

test('审核站回来 RECORDED(mode 不是 RECORD):只说已记录,不说审核通过,不出已核验、不出重拍次数', () => {
  const kit = kitOf({ agreementRequired: false, verdict: 'RECORDED', passed: true, tries: 1, maxTries: 3,
    photoVerified: false, rewardCeiling: 'XP_BADGE_ONLY', lastUrl: 'media-asset:701' })
  const screen = screenOf(kit)
  assert.equal(screen.verdict, '已记录')
  assert.doesNotMatch(screen.verdict, /通过|审核/)
  assert.equal(screen.verifiedNote || '', '')
  assert.equal(screen.triesLabel, '')
})

test('审图开着时屏上与今天逐字相同', () => {
  const pass = screenOf(kitOf({ agreementRequired: true, verdict: 'PASS', passed: true, tries: 1, maxTries: 3, photoVerified: true }))
  assert.equal(pass.verdict, '通过审核，照片收进证据卡')
  const old = screenOf(kitOf({ verdict: 'REJECT', passed: false, tries: 1, maxTries: 3, lastReason: '没拍到招牌' }))
  assert.equal(old.verdict, '还差一点，再拍一张')
  assert.equal(old.triesLabel, '还能重拍 2 次')
})

test('三处问同意的入口都认 recordOnly:提交、整屏打开前、按动作名分流', () => {
  const page = fs.readFileSync(path.join(ROOT, 'pages/play/index.js'), 'utf8')
  assert.match(page, /\(kit\.recordOnly \? Promise\.resolve\(\) : this\._ensurePhotoConsent\(current\)\)\.then/)
  assert.match(page, /if \(option\.name === 'SUBMIT_PHOTO_CHECK'\) \{\s*const consentCurrent/)
  const pops = fs.readFileSync(path.join(ROOT, 'pages/play/utils/play-stage-pops.js'), 'utf8')
  assert.match(pops, /k\.type === 'photocheck' && !k\.recordOnly && !k\.passed/)
})

let spec, asked
beforeEach(() => {
  asked = 0
  global.Behavior = b => b
  global.Page = p => { spec = p }
  global.wx = { getStorageSync: () => '', setStorageSync() {}, removeStorageSync() {}, getSystemInfoSync: () => ({}), getWindowInfo: () => ({}), showToast() {} }
  global.getApp = () => ({ getUserID: () => 7, globalData: {}, requestSeparateConsent: async () => { asked++ } })
  const file = require.resolve(path.join(ROOT, 'pages/play/utils/play-stage-pops.js')); delete require.cache[file]
})

test('整屏打开前:不跑 AI 审图的站直接开相机,不先问同意;审核站照旧先问', () => {
  const pops = require(path.join(ROOT, 'pages/play/utils/play-stage-pops.js'))
  const open = pops.methods()
  assert.equal(typeof open.openKitStart, 'function', 'openKitStart 在')
  const run = (kit) => {
    let expanded = 0, consent = 0
    const host = Object.assign({}, open, { data: { playKit: { kit } }, _playDisposed: false,
      expandPlayKit() { expanded++ }, _ensurePhotoConsent() { consent++; return new Promise(() => {}) } })
    host.openKitStart({ currentTarget: { dataset: { origin: 'card' } } })
    return { expanded, consent }
  }
  assert.deepEqual(run(kitOf({ agreementRequired: false })), { expanded: 1, consent: 0 })
  assert.deepEqual(run(kitOf({})), { expanded: 0, consent: 1 })
})
