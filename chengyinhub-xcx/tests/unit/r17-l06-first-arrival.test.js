'use strict'
// r17 L06 = 路线图 #6 首局到站体验(c1 P0-1 / P0-2 / P1-5、g3#8):
//   第一章末「去起点」卡(距离 + 腾讯地图导航)、拦截弹窗写实际距离、拒绝定位不再悄悄降成桌面完成、
//   进入 50 米震动 + 横幅「你到了：X」、开场视频常驻「跳过」。只用前台定位,到达政策(300–500 米 + 我已到达)不变。
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.join(__dirname, '../..')
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8')

function stub(rel, exports) {
  const p = require.resolve(path.join(ROOT, rel))
  const saved = require.cache[p]
  require.cache[p] = { id: p, filename: p, loaded: true, exports }
  return () => { if (saved) require.cache[p] = saved; else delete require.cache[p] }
}

function freshRsm() {
  const p = path.join(ROOT, 'pages/play/utils/run-start-mode.js')
  delete require.cache[p]
  return require(p)
}

/** 开局前的页面(城市定向、还没完成站、首站有坐标) */
function startPage(rsm, over) {
  const node = { nodeId: 11, name: '1 · 外滩源', address: '圆明园路 1 号', lat: 31.24, lng: 121.49, chapterId: 1, done: false }
  return Object.assign({
    data: Object.assign({ mode: 1, isPreview: false, isMock: false, gpsOk: true, carol: false, chapter: { id: 1 }, nextNode: { nodeId: 11 }, nodes: [node], chapterParas: [] }, rsm.data),
    setData(p) { for (const k of Object.keys(p)) { const m = /^chapterParas\[(\d+)\]\.(\w+)$/.exec(k); if (m) this.data.chapterParas[+m[1]][m[2]] = p[k]; else this.data[k] = p[k] } },
    _sessionKey: () => 'k1',
    _loc: { latitude: 0, longitude: 0, accuracy: 20 },
    haversine: () => 1234,
    _startLocationNeeded() { return !this.data.nodes.some((n) => n.done) },
    _arriveTarget() { return this.data.nodes[0] },
    _isStoryGame: () => false,
  }, rsm.methods(), over || {})
}

test('farText:约 N 米 / 公里 · 步行 N 分钟(80 米/分钟,与罗盘同口径);没有距离 = 空', () => {
  const rsm = freshRsm()
  assert.equal(rsm.farText(320), '约 320 米 · 步行 4 分钟')
  assert.equal(rsm.farText(1234), '约 1.2 公里 · 步行 16 分钟')
  assert.equal(rsm.farText(null), '')
  assert.equal(rsm.farText(undefined), '')
})

test('「去起点」卡:本局还没开局时插在故事流末尾(首站截断处),写站名 / 地址 / 距离', () => {
  const rsm = freshRsm()
  const page = startPage(rsm)
  const items = [{ kind: 'text', text: '第一章正文' }]
  page._placeGoStart(items, false)
  assert.deepEqual(items[1], { kind: 'gostart', nodeId: 11, name: '外滩源', addr: '圆明园路 1 号', far: '约 1.2 公里 · 步行 16 分钟' })

  const none = (over, readOnly, list) => { const p = startPage(rsm, over); const it = list || []; if (over && over.data) Object.assign(p.data, over.data); p._placeGoStart(it, !!readOnly); return it.filter((x) => x.kind === 'gostart').length }
  assert.equal(none(null, true), 0, '只读回看不出')
  assert.equal(none({ _isStoryGame: () => true }), 0, '故事玩法站不用走过去')
  assert.equal(none({ _runStartMode: 'DESK' }), 0, '服务端记了桌面完成不出')
  assert.equal(none({ _runStartMode: 'ALT' }), 0, '替代站开局不出')
  assert.equal(none(null, false, [{ kind: 'kit', nodeId: 11 }]), 0, '流里已有这一站的玩法块')
  const started = startPage(rsm); started.data.nodes = started.data.nodes.concat({ nodeId: 12, done: true, lat: 1, lng: 1 })
  const it2 = []; started._placeGoStart(it2, false); assert.equal(it2.length, 0, '已开局不出')
  const carol = startPage(rsm, { _startLocationNeeded: () => false })   // 页面上 = !_freeStart() && 没完成站
  const it3 = []; carol._placeGoStart(it3, false); assert.equal(it3.length, 0, '圣诞颂歌不卡开局')
  const other = startPage(rsm); other.data.chapter = { id: 2 }
  const it4 = []; other._placeGoStart(it4, false); assert.equal(it4.length, 0, '首站不在本章')
  const preview = startPage(rsm); preview.data.isPreview = true
  const it5 = []; preview._placeGoStart(it5, false); assert.equal(it5.length, 0, '试玩不出')
  const noFix = startPage(rsm, { _loc: null })
  const it6 = []; noFix._placeGoStart(it6, false); assert.equal(it6[0].far, '', '没定位:只写站名地址,不写距离')
})

test('拦截弹窗写出实际距离;不是「太远」的文案原样', () => {
  const rsm = freshRsm()
  const page = startPage(rsm)
  assert.equal(page._farNote('离起点太远，请到起点 300 米内再开始'), '离起点太远：你离「外滩源」约 1.2 公里 · 步行 16 分钟，请到起点 300 米内再开始')
  assert.match(page._farNote(''), /^离起点太远：你离「外滩源」约 1\.2 公里/)
  assert.equal(page._farNote('没有取到定位，请开启定位后重试'), '没有取到定位，请开启定位后重试')
  const noFix = startPage(rsm, { _loc: null })
  assert.equal(noFix._farNote('离起点太远，请到起点 300 米内再开始'), '离起点太远，请到起点 300 米内再开始', '没定位就不编距离')
  const desk = startPage(rsm, { _runStartMode: 'DESK' })
  assert.equal(desk._farNote(''), '离起点太远，请到起点 300 米内再开始', '桌面完成不报距离')
  const later = startPage(rsm); later.data.nodes[0].done = true
  assert.equal(later._farNote('离这一站太远'), '离这一站太远', '开局后的站不改写成「起点」')
})

test('_startRefusal:正文带距离 / 精度不足写误差;「换个方式」表第一项 = 导航;取消 / 知道了不跳腾讯地图(Round-2)', () => {
  const shown = []
  const undo = [stub('utils/modal.js', { show: (o) => shown.push(o) }), stub('utils/loading.js', { show() {}, hide() {} })]
  const rsm = freshRsm()
  try {
    const src = read('pages/play/index.js')
    const start = src.indexOf('  _startRefusal(message, retry) {')
    const body = src.slice(start, src.indexOf('\n  _startTooFar(node) {'))
    const playAccuracy = require('../../pages/play/utils/play-accuracy.js'), locOnce = require('../../pages/play/utils/play-location-once.js')   // integ/r17:合 L23 后正文用 playAccuracy.ACCURACY_LOW_ADVICE、拒权走 locOnce.failKind
    const fn = new Function('cyModal', 'cyLoading', 'keepMeasure', 'START_ACCURACY_LOW_TEXT', 'ARRIVAL_START_RADIUS_TEXT', 'arrivalReading', 'playAccuracy', 'locOnce',
      'return ({' + body.replace(/\s*\/\*\*[^]*$/, '').replace(/,\s*$/, '') + '})._startRefusal')(
      { show: (o) => shown.push(o) }, { show() {}, hide() {} }, (t) => t, '定位不准，再试一次', '300 米', { stamp: (x) => x }, playAccuracy, locOnce)
    let navs = 0, offers = []
    const page = startPage(rsm, { _startRefusal: fn, _isPlayAccountCurrent: () => true, onGoStartNav() { navs++ }, _offerStartModes(r, nav) { offers.push(nav); return true } })
    page._startRefusal('离起点太远，请到起点 300 米内再开始', () => {})
    assert.equal(shown[0].title, '还没到起点')
    assert.match(shown[0].content, /你离「外滩源」约 1\.2 公里 · 步行 16 分钟/)
    assert.equal(shown[0].cancelText, '换个方式')
    shown[0].success({ confirm: false, cancel: true })
    assert.deepEqual(offers, [true], '换方式表里第一项是导航')

    page._runStartMode = 'ALT'   // 已不能换开局方式
    page._startRefusal('离起点太远，请到起点 300 米内再开始', () => {})
    assert.equal(shown[1].cancelText, '知道了')
    shown[1].success({ confirm: false, cancel: true })
    assert.equal(navs, 0, '取消不打开腾讯地图')
    assert.deepEqual(offers, [true], '不能换方式时也不弹表')

    page._runStartMode = ''
    page._loc = { latitude: 0, longitude: 0, accuracy: 260 }
    page._startRefusal('定位不准，再试一次', () => {})
    assert.equal(shown[2].title, '定位不准，再试一次')
    assert.equal(shown[2].content, '误差约 260 米。' + playAccuracy.ACCURACY_LOW_ADVICE, 'c1 P0-2:精度不足不再是空正文;integ/r17 合 L23 c7-P2-5 精确位置出路')
  } finally { undo.forEach((u) => u()) }
})

test('导航去起点:wx.openLocation 用节点 GCJ-02 坐标,不需要定位权限;表里选「导航去起点」同一条', () => {
  const opened = []
  const savedWx = global.wx
  global.wx = { openLocation: (o) => opened.push(o) }
  try {
    const rsm = freshRsm()
    const page = startPage(rsm, { _playLocationDeclined: false })
    page.onGoStartNav({ type: 'tap' })
    assert.deepEqual(opened[0], { latitude: 31.24, longitude: 121.49, name: '外滩源', address: '圆明园路 1 号', scale: 17 })
    page._offerStartModes(null, true)
    assert.equal(page.data.startModeSheetItems[0], '导航去起点')
    page.onStartModeSelect({ detail: { index: 0 } })
    assert.equal(opened.length, 2)
    assert.equal(page.data.startModeSheetShow, false)
  } finally { global.wx = savedWx }
})

test('进入 50 米点亮区:震一下 + 顶部提示「你到了：X」4 秒;每站一次;试玩不出;减弱动效不震;不自动到达', () => {
  const toasts = []
  const undo = [stub('utils/toast.js', (t, o) => toasts.push([t, o && o.duration]))]
  const p = path.join(ROOT, 'pages/play/utils/play-location-once.js')
  delete require.cache[p]
  const savedWx = global.wx
  const vib = []
  global.wx = { vibrateShort: (o) => vib.push(o) }
  try {
    const locOnce = require(p)
    const page = Object.assign({ data: { isPreview: false, isMock: false }, setData(x) { Object.assign(this.data, x) } }, locOnce.methods())
    page._arriveCue({ nodeId: 3, name: '外滩源' })
    assert.equal(vib.length, 1)
    assert.equal(vib[0].type, 'heavy')
    assert.deepEqual(toasts, [['你到了：外滩源', 4000]])
    page._arriveCue({ nodeId: 3, name: '外滩源' })
    page._arriveCue({ nodeId: 9, name: '2 · 外白渡桥' }); assert.equal(toasts.pop()[0], '你到了：外白渡桥', 'Round-2:站名去序号'); vib.pop()
    assert.equal(vib.length, 1, '同一站只提醒一次')
    assert.equal(toasts.length, 1)
    const preview = Object.assign({ data: { isPreview: true }, setData() {} }, locOnce.methods())
    preview._arriveCue({ nodeId: 3, name: 'x' })
    assert.equal(vib.length + toasts.length, 2, '试玩不出')
    const calm = Object.assign({ data: { reducedMotion: true }, setData() {} }, locOnce.methods())
    calm._arriveCue({ nodeId: 4, name: '外白渡桥' })
    assert.equal(vib.length, 1, '减弱动效不震(走 motion.haptic)')
    assert.equal(toasts[1][0], '你到了：外白渡桥', '提示照出')
  } finally { global.wx = savedWx; undo.forEach((u) => u()); delete require.cache[p] }
  const src = read('pages/play/utils/play-location-once.js')
  assert.match(src, /if \(this\.data\.nearNodeId !== node\.nodeId\) \{ this\.setData\(\{ nearNodeId: node\.nodeId \}\); if \(typeof this\._arriveCue === 'function'\) this\._arriveCue\(node\); \}/, '只在点亮那一下提醒,仍只点亮「我已到达」')
  assert.doesNotMatch(src.slice(src.indexOf('_arriveCue(node) {'), src.indexOf('_arriveRefix')), /arrive\(/, '提醒里不发到达')
})

test('故事流渲染「去起点」卡:导航 / 我到起点了(= 章末那一行 onStoryDone),仍是一个 .chfull__para 里的分支', () => {
  const wxml = read('pages/play/index.wxml')
  const m = /<view wx:elif="\{\{item\.kind === 'gostart'\}\}"[^\n]*/.exec(wxml)
  assert.ok(m, '有 gostart 分支')
  assert.match(m[0], /catchtap="onGoStartNav">腾讯地图导航<\/cy-btn>/)
  assert.match(m[0], /catchtap="onStoryDone">我到起点了<\/cy-btn>/)
  assert.match(m[0], /\{\{item\.far\}\}/)
  const js = read('pages/play/index.js')
  assert.match(js, /this\._placeGoStart\(items, readOnly\); this\._pushStoryTasks\(items, nodes, blocks, readOnly, curMood\);/)
  // 章末那一行(轻点 · 去下一站)不被卡挡住:gostart 不是待完成的玩法块
  const { storyEndReady } = require(path.join(ROOT, 'pages/play/utils/story-tap.js'))
  assert.equal(storyEndReady([{ kind: 'text' }, { kind: 'gostart' }]), true)
})

test('开场视频 / 飞越动画:右下角常驻「跳过」(同级 view,有按压态),视频直接当播完、动画落终帧', () => {
  const wxml = read('pages/playkit/components/route-fly/index.wxml')
  assert.match(wxml, /<view class="fv__skip" wx:if="\{\{!leg && !cardOn && \(vmode === 'video' \|\| ready\)\}\}" catchtap="onSkip" aria-role="button" hover-class="op2__go--on"/)
  assert.ok(wxml.indexOf('class="fv__skip"') > wxml.indexOf('<video id="flyVideo"'), '画在 video 之后(同级,层级在上)')
  const js = read('pages/playkit/components/route-fly/index.js')
  const body = js.slice(js.indexOf('    onSkip() {'), js.indexOf('    onGo() {'))
  assert.match(body, /if \(this\._vid\) \{ this\._vEnd\(\); return; \}/)
  assert.doesNotMatch(body, /!this\._begun\) return/, '还没起跑也能跳')
  // 跑一遍:视频模式 → _vEnd;动画模式 → _settle(T_END)
  const onSkip = new Function('return ({' + body.replace(/,\s*$/, '') + '}).onSkip')()
  let ended = 0, settled = null
  const vid = { _vid: {}, _vEnd() { ended++ }, data: {} }
  onSkip.call(vid)
  assert.equal(ended, 1)
  const anim = { _tl: { T_END: 9000 }, data: { cardOn: false, legOn: false }, _settle(t) { settled = t }, setData(p) { Object.assign(this.data, p) } }
  onSkip.call(anim)
  assert.equal(settled, 9000)
  assert.equal(anim._begun, true)
  assert.equal(anim.data.blackOff, true)
  assert.match(read('pages/playkit/components/route-fly/index.wxss'), /\.fv__skip \{[^}]*z-index:6;/)
})
