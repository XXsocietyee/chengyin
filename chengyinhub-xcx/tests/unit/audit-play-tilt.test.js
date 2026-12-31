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

test('换算与原型同式:gamma/25、(beta-50)/25,夹在 -1..1;平滑交给每帧消费方(原型 tickGrav)', () => {
  // code-perf P0-4d:写给视图层的目标只留一位小数(0.1 死区),手持微动不再一直唤醒 tiltFrame
  assert.equal(kit.fmt(kit.target({ gamma: 25, beta: 75 })), '1.0,1.0')
  assert.equal(kit.fmt(kit.target({ gamma: 5, beta: 45 })), '0.2,-0.2')
  assert.equal(kit.fmt(kit.target({ gamma: 400, beta: -400 })), '1.0,-1.0')
  assert.equal(kit.TILT_MS, 250)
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

test('开始听:节流 250ms 才 setData 一次;停:注销回调、关传感器、清掉倾角', (t) => {
  t.mock.timers.enable({ apis: ['Date'] })
  const { p, calls } = fakePage()
  p._tiltStart()
  assert.equal(calls.start, 1)
  calls.on({ gamma: 5, beta: 50 }); assert.equal(p.data.tilt, '0.2,0.0')
  calls.on({ gamma: 10, beta: 50 }); assert.equal(p.data.tilt, '0.2,0.0', '250ms 内不再写')
  assert.deepEqual(p._tiltRaw, { x: 0.4, y: 0 }, '节流期间的读数照样给画布')
  t.mock.timers.tick(250)
  calls.on({ gamma: 10, beta: 50 }); assert.equal(p.data.tilt, '0.4,0.0')
  p._tiltStop()
  assert.equal(calls.off, 1); assert.equal(calls.stop, 1); assert.equal(p.data.tilt, ''); assert.equal(p._tiltRaw, null)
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

function rafOwner(map) {
  const q = []
  return { q, selectAllComponents: (sel) => map[sel] || [], requestAnimationFrame: (f) => q.push(f),
    run(n) { for (let i = 0; i < n && q.length; i++) q.shift()() } }
}

test('视图层:倾角是目标,每帧插 0.06(原型 tickGrav);插到头章节图 rotateY ±6°、rotateX 多 -5°,图反向挪;减弱动态当场清零', () => {
  const w = loadWxs()
  const hero = el({ top: 322, height: 200 }), img = el({ top: 322, height: 200 })
  const owner = rafOwner({ '.hero': [hero], '.hero__img': [img] })
  const host = el({ top: 0, height: 844 })
  w.tilt('1,-1', '', owner, host)
  owner.run(1)
  assert.equal(hero.style.transform, 'perspective(900px) rotateX(0.30deg) rotateY(0.36deg)', '第一帧只走 6%')
  owner.run(400)
  assert.equal(owner.q.length, 0, '插到头就停,不空转')
  assert.equal(hero.style.transform, 'perspective(900px) rotateX(5.00deg) rotateY(6.00deg)')
  assert.equal(img.style.transform, 'scale(1.08) translate3d(-10.0px,8.0px,0)')
  host.ds.rm = 1
  w.tilt('1,-1', '', owner, host)
  assert.equal(hero.style.transform, 'perspective(900px) rotateX(0.00deg) rotateY(0.00deg)')
})

test('视图层:背景各层按外观系数随倾角挪(星尘 -7.5/-5、末世 -28/-22、纸 -4/-4、城市 -22/-18、圣诞 -3/0),跟字滚的位移照留', () => {
  const w = loadWxs()
  const mk = (tx, ty) => { const e = el({ top: 0, height: 2532 }); e.ds = { tx: String(tx), ty: String(ty) }; e.st = {}; e.getState = () => e.st; return e }
  const bg = mk(-28, -22), city = mk(-22, -18), knit = mk(-3, '')
  city.ds.k = '0.08'; city.st.span = 1000
  const owner = rafOwner({ '.pw-tilt': [bg, city, knit], '.pw-move': [city] })
  const host = el({ top: 0, height: 844 })
  w.tilt('1,1', '', owner, host); owner.run(400)
  assert.equal(bg.style.transform, 'translate3d(-28.0px,-22.0px,0)')
  assert.equal(knit.style.transform, 'translate3d(-3.0px,0.0px,0)')
  const scrollHost = Object.assign(el({ top: 0, height: 844 }), { getDataset: () => ({}) })
  w.scroll({ instance: scrollHost, detail: { scrollTop: 500, scrollHeight: 3000 } }, Object.assign(owner, { callMethod() {} }))
  assert.equal(city.style.transform, 'translate3d(-22.0px,-58.0px,0)', '滚 500 × 0.08 = 40,再加倾角 -18')
  const proto = require('../../pages/play/utils/proto-world.js')
  assert.deepEqual(proto.DEPTH, { stardust: [-7.5, -5], survival: [-28, -22], paper: [-4, -4], xmas: [-3, 0] })
  assert.deepEqual(proto.depthOf({ style: 'SURVIVAL' }), [-28, -22])
  assert.deepEqual(proto.depthOf({ style: 'CITY' }), [0, 0])
  const wxml = read('pages/play/index.wxml')
  assert.match(wxml, /class="look-city pw-move pw-tilt" data-k="0\.08" data-tx="-22" data-ty="-18"/)
  assert.match(wxml, /class="pw-sheet pw-move pw-tilt"[^>]*data-tx="-4" data-ty="-4"/)
  assert.match(wxml, /class="pw-bg pw-tilt"[^>]*data-tx="\{\{lookDepth\[0\]\}\}" data-ty="\{\{lookDepth\[1\]\}\}"/)
})

test('画布星场:倾角是相机目标,每帧插 0.06,camX = gx·150(原型 world.js:105);减弱动态归零', () => {
  const proto = require('../../pages/play/utils/proto-world.js')
  const w = { fam: 'survival', tx: 0, ty: 0, gx: 0, gy: 0, v: 0 }
  const c = { save() {}, restore() {}, fillRect() {}, set fillStyle(v) {}, set globalAlpha(v) {} }
  proto.tilt(w, 1, -1)
  proto.draw(w, c, 1000, false)
  assert.equal(w.gx.toFixed(2), '0.06'); assert.equal(w.gy.toFixed(2), '-0.06')
  proto.draw(w, c, 1016, true)
  assert.equal(w.gx, 0); assert.equal(w.gy, 0)
  assert.match(read('pages/play/utils/proto-world.js'), /const camX = \(w\.gx \|\| 0\) \* 150, camY = \(w\.gy \|\| 0\) \* 100 - w\.p \* 120/)
  // BUG-17 2026-12-20:play-look 的远景画布逐帧已无调用方(阅读面不挂画布,1.06 业主真机)并删除;proto-world 的倾角算法照旧
})

test('视图层:漂浮物侧向重力 GR.x * 14(原型 fx.js:44);模板把节流后的倾角交给观察器', () => {
  const src = read('pages/play/utils/wxs/story-lines.wxs')
  assert.match(src, /p\.vx \+= \(Math\.sin\(t \* \(xmas \? 0\.5 : 0\.6\) \+ p\.ph\) \* 6 \+ FX\.gx \* 14 - p\.vx \* 0\.8\) \* dt;/)
  assert.match(read('pages/play/index.wxml'), /bindscroll="\{\{slines\.scroll\}\}" change:tilt="\{\{slines\.tilt\}\}" tilt="\{\{tilt\}\}" data-star/)
})

test('页面接线:开章 / 门收起 / 回前台开;切后台 / 卸载停', t => {
  const js = read('pages/play/index.js')
  assert.match(js, /if \(!this\.data\.chapterGate\.show\) this\._tiltStart\(\);/)
  assert.match(js, /this\._runChapterEntrance\(\); \} else this\._orderDone\('gate'\);\n\s+this\._tiltStart\(\);/)
  const { page } = require('../lib/play-page').loadPlay()
  const calls = []
  for (const name of ['_checkDiceReview', '_clearDiceReview', '_tiltStart', '_tiltStop', '_stopStationBgm']) page[name] = () => calls.push(name)
  t.mock.method(require('../../pages/play/utils/dice-lead'), 'revoke', () => calls.push('revoke'))
  page.data.chapterFull = false
  page.onShow()
  assert.ok(!calls.includes('_tiltStart'))
  calls.length = 0
  page.data.chapterFull = true
  page.onShow()
  assert.deepEqual(calls.slice(0, 2), ['_checkDiceReview', '_tiltStart'])
  calls.length = 0
  page.onHide()
  assert.deepEqual(calls.slice(0, 3), ['_clearDiceReview', 'revoke', '_tiltStop'])
  calls.length = 0
  page.onUnload()
  assert.ok(calls.includes('_tiltStop') && calls.indexOf('_tiltStop') < calls.indexOf('_stopStationBgm'))
})
