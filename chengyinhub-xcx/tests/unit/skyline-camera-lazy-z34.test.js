'use strict'
// 真机 z34 Q73(Skyline):进站 / 续玩时页内 <camera> 自动挂上 → 闪退 / 页面冻住 / ANR。
// 合同:Skyline 下 <camera> 只在玩家按快门后挂、收起 / 拍完即卸(wx:if;官方 camera.html「同一页面只能插入一个 camera 组件」,CameraContext 无释放接口);
// 扫码在 Skyline 不挂页内相机(走 wx.scanCode 旁路);WebView 行为不变。
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const test = require('node:test')
const ROOT = path.join(__dirname, '../..')
const KIT = 'pages/playkit/components/'
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8')
function load(rel) {
  let def = null
  const prevC = global.Component, prevB = global.Behavior
  global.Behavior = (b) => b; global.Component = (d) => { def = d }
  const file = path.join(ROOT, rel)
  delete require.cache[require.resolve(file)]
  try { require(file) } finally { global.Component = prevC; global.Behavior = prevB }
  return def
}
function inst(def, data, renderer) {
  const c = Object.assign({ renderer, data: Object.assign({}, def.data, data), _timers: [],
    setData(p) { Object.assign(this.data, p) }, triggerEvent() {}, selectComponent() { return null } }, def.methods)
  return c
}
// 与 wxml 同一条件:<camera wx:if="{{phase === 'cam' && camOn && camReady && (!_sky || camGo)}}">
const ocCamMounted = (d) => d.phase === 'cam' && d.camOn && d.camReady && (!d._sky || d.camGo)

test('拍物成卡:Skyline 开卡不挂相机;第一下快门才挂(不拍照);收起即卸', () => {
  assert.match(read(KIT + 'playkit-objectcard/index.wxml'), /<camera wx:if="\{\{phase === 'cam' && camOn && camReady && \(!_sky \|\| camGo\)\}\}"/)
  const def = load(KIT + 'playkit-objectcard/index.js')
  const prevWx = global.wx; let shots = 0
  global.wx = { createCameraContext: () => ({ takePhoto() { shots += 1 } }) }
  try {
    const c = inst(def, { phase: 'cam', camOn: true, camReady: true, _sky: true }, 'skyline')
    assert.equal(ocCamMounted(c.data), false, '开卡 / 续玩时不挂原生相机')
    c.onShutter()
    assert.equal(c.data.camGo, true); assert.equal(shots, 0, '第一下只是打开相机')
    assert.equal(ocCamMounted(c.data), true)
    c.onShutter(); assert.equal(shots, 1, '第二下才拍')
    c.data.busy = false
    def.observers.show.call(c, false)
    assert.equal(c.data.camGo, false); assert.equal(ocCamMounted(c.data), false, '收起即卸')
    // WebView:照旧开卡就挂,收起卸
    const w = inst(def, { phase: 'cam', camOn: true, camReady: true, _sky: false }, 'webview')
    assert.equal(ocCamMounted(w.data), true)
    def.observers.show.call(w, false); assert.equal(w.data.camOn, false)
  } finally { global.wx = prevWx }
})

test('拍照审核:Skyline 开卡 / 报错重试不自动挂相机,只有按快门(tapped)才挂;拍完即卸', () => {
  const js = read(KIT + 'playkit-photocheck/index.js')
  assert.match(js, /\(this\.renderer === 'skyline' && !tapped\)\) return;/)
  assert.match(js, /this\._camErr = false;\n\s*this\._armCam\(true, true\);/, '只有 _askCam(按快门)传 tapped')
  assert.match(js, /if \(this\.renderer === 'skyline'\) this\.setData\(\{ liveCam: false, aim: false \}\); this\._emitShot/)
  const def = load(KIT + 'playkit-photocheck/index.js')
  const prevWx = global.wx
  global.wx = { getDeviceInfo: () => ({ platform: 'android' }), getSetting: ({ success }) => success({ authSetting: {} }) }
  try {
    const c = inst(def, { show: true, inline: false, liveCam: false, reducedMotion: true }, 'skyline')
    c._armCam(); assert.equal(c.data.liveCam, false, '开卡不挂')
    c._armCam(true); assert.equal(c.data.liveCam, false, '报错重试不挂')
    c._armCam(true, true); assert.equal(c.data.liveCam, true, '按快门才挂')
    const w = inst(def, { show: true, inline: false, liveCam: false, reducedMotion: true }, 'webview')
    w._armCam(); assert.equal(w.data.liveCam, true, 'WebView 照旧开卡就挂')
  } finally { global.wx = prevWx }
})

test('扫码显形:Skyline 不挂页内 <camera>(camLive 恒假 → wx.scanCode 旁路两键);WebView 照旧', () => {
  // 2026-12-27 定了:普通页四档开半屏取景,圣诞仅显形,Skyline 一律不挂页内相机
  assert.match(read(KIT + 'playkit-scan/index.js'), /camLive: \(!this\.data\.carol \|\| kindKey === '显形'\) && !this\._camErr && cameraScanCodeSupported\(\) && this\.renderer !== 'skyline',/)
  assert.match(read(KIT + 'playkit-scan/index.wxml'), /<view class="sc__cam" wx:if="\{\{camLive && !arLive\}\}">\s*<camera /)
})
