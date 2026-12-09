'use strict'
/* AUDIT-PLAY 2.3 / 5.2(业主 2026-12-09 同意陀螺仪):原型 fx.js:3-5 TILT/GR、44 漂浮物侧向重力 GR.x*14、73-77 heroTilt
 * (rotateX GR.y*-5 + k*-3、rotateY GR.x*6,图反向 GR.x*-10 / GR.y*-8 + k*10)。
 * 逻辑层 tilt.js 听 wx.onDeviceMotionChange、低通 + 节流 setData;视图层 story-lines.wxs 用它倾图、推漂浮物。减弱动态 / 后台不听。 */
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const read = (p) => fs.readFileSync(path.resolve(__dirname, '../..', p), 'utf8')
const kit = require('../../pages/play/utils/tilt.js')

function loadWxs() {
  const src = read('pages/play/utils/wxs/story-lines.wxs')
  const module = { exports: {} }
  // eslint-disable-next-line no-new-func
  new Function('module', 'getDate', src)(module, () => new Date())
  return module.exports
}
function el(rect) {
  const e = { style: null, rect, ds: {}, getBoundingClientRect: () => rect, setStyle(s) { e.style = s }, getDataset: () => e.ds }
  return e
}

test('换算与原型同式:gamma/25、(beta-50)/25,夹在 -1..1;读数低通 .3', () => {
  const g = kit.smooth({ x: 0, y: 0 }, { gamma: 25, beta: 75 })
  assert.equal(kit.fmt(g), '0.30,0.30')
  const big = kit.smooth({ x: 1, y: -1 }, { gamma: 400, beta: -400 })
  assert.equal(kit.fmt(big), '1.00,-1.00')
})

function fakePage(data) {
  const calls = { on: null, start: 0, stop: 0, off: 0 }
  global.wx = {
    onDeviceMotionChange: (cb) => { calls.on = cb },
    offDeviceMotionChange: () => { calls.off++ },
    startDeviceMotionListening: () => { calls.start++ },
    stopDeviceMotionListening: () => { calls.stop++ },
  }
  const p = Object.assign({ data: Object.assign({ reducedMotion: false, lookOn: true, chapterFull: true, tilt: '' }, data) }, kit.methods)
  p.setData = function (patch) { Object.assign(this.data, patch) }
  return { p, calls }
}

test('开始听:节流 100ms 才 setData 一次;停:注销回调、关传感器、清掉倾角', (t) => {
  t.mock.timers.enable({ apis: ['Date'] })
  const { p, calls } = fakePage()
  p._tiltStart()
  assert.equal(calls.start, 1)
  calls.on({ gamma: 25, beta: 50 }); assert.equal(p.data.tilt, '0.30,0.00')
  calls.on({ gamma: 25, beta: 50 }); assert.equal(p.data.tilt, '0.30,0.00', '100ms 内不再写')
  t.mock.timers.tick(100)
  calls.on({ gamma: 25, beta: 50 }); assert.equal(p.data.tilt, '0.66,0.00', '节流期间的读数也进了低通')
  p._tiltStop()
  assert.equal(calls.off, 1); assert.equal(calls.stop, 1); assert.equal(p.data.tilt, '')
  delete global.wx
})

test('减弱动态 / 没有外观 / 不在故事流:不听;听着时切到减弱动态 → 自己停', (t) => {
  t.mock.timers.enable({ apis: ['Date'] })
  for (const d of [{ reducedMotion: true }, { lookOn: false }, { chapterFull: false }]) {
    const { p, calls } = fakePage(d)
    p._tiltStart(); assert.equal(calls.start, 0)
  }
  const { p, calls } = fakePage()
  p._tiltStart(); t.mock.timers.tick(200)
  p.data.reducedMotion = true
  calls.on({ gamma: 25, beta: 50 })
  assert.equal(calls.stop, 1); assert.equal(p.data.tilt, '')
  delete global.wx
})

test('已在听时再开(章节门关过传感器):只重开传感器,不重复注册', () => {
  const { p, calls } = fakePage()
  p._tiltStart(); const cb = calls.on
  p._tiltStart()
  assert.equal(calls.start, 2); assert.equal(calls.on, cb)
  delete global.wx
})

test('视图层:倾角让章节图 rotateY ±6°、rotateX 多 -5°,图反向挪;减弱动态清零', () => {
  const w = loadWxs()
  const hero = el({ top: 322, height: 200 }), img = el({ top: 322, height: 200 })
  const owner = { selectAllComponents: (sel) => (sel === '.hero' ? [hero] : sel === '.hero__img' ? [img] : []) }
  const host = el({ top: 0, height: 844 })
  w.tilt('1,-1', '', owner, host)
  assert.equal(hero.style.transform, 'perspective(900px) rotateX(5.00deg) rotateY(6.00deg)')
  assert.equal(img.style.transform, 'scale(1.08) translate3d(-10.0px,8.0px,0)')
  host.ds.rm = 1
  w.tilt('1,-1', '', owner, host)
  assert.equal(hero.style.transform, 'perspective(900px) rotateX(0.00deg) rotateY(0.00deg)')
})

test('视图层:漂浮物侧向重力 GR.x * 14(原型 fx.js:44);模板把节流后的倾角交给观察器', () => {
  const src = read('pages/play/utils/wxs/story-lines.wxs')
  assert.match(src, /p\.vx \+= \(Math\.sin\(t \* \(xmas \? 0\.5 : 0\.6\) \+ p\.ph\) \* 6 \+ FX\.gx \* 14 - p\.vx \* 0\.8\) \* dt;/)
  assert.match(read('pages/play/index.wxml'), /bindscroll="\{\{slines\.scroll\}\}" change:tilt="\{\{slines\.tilt\}\}" tilt="\{\{tilt\}\}" data-star/)
})

test('页面接线:开章 / 门收起 / 回前台开;切后台 / 卸载停', () => {
  const js = read('pages/play/index.js')
  assert.match(js, /if \(!this\.data\.chapterGate\.show\) this\._tiltStart\(\);/)
  assert.match(js, /this\._runChapterEntrance\(\); \}\n\s+this\._tiltStart\(\);/)
  assert.match(js, /onShow\(\) \{\n\s+if \(this\.data\.chapterFull\) this\._tiltStart\(\);/)
  assert.match(js, /onHide\(\) \{\n\s+this\._tiltStop\(\);/)
  assert.match(js, /this\._tiltStop\(\);\n\s+this\._stopStationBgm\(\);/)   // 卸载:停传感器排在停配乐前(#188 的起播计时要紧挨着停主题配乐)
})
