'use strict'
/* motion-depth 3/4:星尘章节门三棱锥照原型 prism.js pyramid() / gates.js gatePyramid 转、摆;各道门的时长走慢放钩子 utils/motion-scale.js。
 * 原型:第一章升起 1.4s 不转;之后 380ms 后转一面 650ms(easeInOutCubic);转完 sin(now/1800)·7° + TILT.x·8° 左右摆;tick 在节点出现前一直跑(_seen)。 */
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const ROOT = path.resolve(__dirname, '../..')
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8')

function loadPrism(clock) {
  const module = { exports: {} }
  vm.runInNewContext(read('pages/playkit/utils/wxs/gate-prism.wxs'), { module, Math, Number, getDate: () => ({ getTime: () => clock.t }) })
  return module.exports
}
function owner() {
  const st = {}, q = [], el = (style) => ({ style, setStyle(s) { Object.assign(this.style, s) } })
  const o = { mounted: false, rot: el({}), sh: [el({}), el({}), el({})], fs: [el({}), el({}), el({})], q,
    getState: () => st, requestAnimationFrame: (f) => q.push(f),
    selectComponent: (sel) => (o.mounted && sel === '.cfp__rot' ? o.rot : null),
    selectAllComponents: (sel) => (!o.mounted ? [] : sel === '.cfp__sh' ? o.sh : sel === '.cfp__f' ? o.fs : []),
    frame() { const f = q.shift(); if (f) f() } }
  return o
}
const rotY = (o) => Number(/rotateY\((-?[\d.]+)deg\)/.exec(o.rot.style.transform || '')[1])

test('转面:rotor 晚几帧才挂上也照样转(原型 tick 见到节点前一直跑),380ms 后起转、650ms 转完一面', () => {
  const clock = { t: 0 }, P = loadPrism(clock), o = owner()
  P.arm({ on: true, from: 0, to: 1, delay: 380, ms: 650, h: 255, x: -10, rm: false, sc: 1 }, null, o)
  for (let i = 0; i < 5; i++) { clock.t += 16; o.frame() }   // 前 5 帧节点还没挂上
  assert.equal(o.q.length, 1, '没见过 rotor 不停')
  o.mounted = true
  clock.t = 380; o.frame(); assert.equal(Math.abs(rotY(o)), 0)
  clock.t = 380 + 325; o.frame(); assert.equal(rotY(o).toFixed(1), '-60.0', '一半时间转一半(easeInOutCubic 对称)')
  clock.t = 1030; o.frame(); assert.ok(Math.abs(rotY(o) + 120 + Math.sin(1030 / 1800) * 7) < 0.01, '转完到 120°,之后开始摆')
  o.mounted = false; clock.t += 16; o.frame(); o.frame()
  assert.equal(o.q.length, 0, '见过以后卸下就停')
})

test('一直没挂上:约 120 帧后停,不空转', () => {
  const clock = { t: 0 }, P = loadPrism(clock), o = owner()
  P.arm({ on: true, from: 0, to: 0, delay: 0, ms: 0, h: 255, x: -10, rm: false }, null, o)
  for (let i = 0; i < 200 && o.q.length; i++) o.frame()
  assert.equal(o.q.length, 0)
})

test('摆动加手机倾斜 TILT.x·8°(复用 chapter-flip 的陀螺仪);减弱动态不摆;慢放时摆动周期跟着拉长', () => {
  const clock = { t: 900 }, P = loadPrism(clock), o = owner(); o.mounted = true
  P.arm({ on: true, from: 0, to: 0, delay: 0, ms: 0, h: 255, x: -10, rm: false, sc: 1 }, null, o)
  P.tilt('0.50,0.00', '', o); clock.t = 1800 * Math.PI; o.frame()
  assert.ok(Math.abs(rotY(o) + 4) < 0.01, 'sin(π)·7 = 0,加 0.5·8 = 4°')
  const o2 = owner(); o2.mounted = true
  P.arm({ on: true, from: 0, to: 0, delay: 0, ms: 0, h: 255, x: -10, rm: false, sc: 4 }, null, o2)
  clock.t = 1800 * 4 * Math.PI / 2; o2.frame()
  assert.ok(Math.abs(rotY(o2) + 7) < 0.01, '慢放 4 倍:sin(t / 7200)')
  const o3 = owner(); o3.mounted = true
  P.arm({ on: true, from: 0, to: 0, delay: 0, ms: 0, h: 255, x: -10, rm: true, sc: 1 }, null, o3)
  P.tilt('1,0', '', o3)
  assert.equal(Math.abs(rotY(o3)), 0, '减弱动态:不摆、不接倾斜')
  const wxml = read('pages/playkit/components/chapter-flip/index.wxml')
  assert.match(wxml, /prop="\{\{prism\}\}" change:prop="\{\{prismx\.arm\}\}" tilt="\{\{tilt\}\}" change:tilt="\{\{prismx\.tilt\}\}"/)
  assert.match(read('pages/playkit/components/chapter-flip/index.js'), /prism: G\.prismMotion\(ci, S, rm, this\._k\) \}[^\n]*\n\s+this\._tiltStart\(\);/)
})

test('慢放钩子:转面 380/650ms、门的计时器、各道门的 CSS 时长都乘 motionScale', () => {
  const G = require('../../pages/playkit/utils/flip-gates.js')
  assert.deepEqual(G.prismMotion(2, 1, false, 4), { on: true, from: 1, to: 2, delay: 1520, ms: 2600, h: 255, x: -10, rm: false, sc: 4 })
  assert.equal(G.prismMotion(2, 1, false).delay, 380)
  const js = read('pages/playkit/components/chapter-flip/index.js')
  assert.match(js, /require\('\.\.\/\.\.\/utils\/motion-scale\.js'\)/)
  assert.match(js, /this\.data\.reducedMotion \? 0 : ms \* \(this\._k \|\| 1\)\)/)
  assert.match(js, /d: \(T\.start \+ i \* T\.per\) \* \(this\._k \|\| 1\)/)
  assert.match(js, /sc\.d \*= this\._k \|\| 1/)
  const wxml = read('pages/playkit/components/chapter-flip/index.wxml')
  assert.match(wxml, /style="\{\{ms \? '--ms:' \+ ms : ''\}\}" bindtap="onTap"/)
  assert.match(wxml, /\{\{item\.d \+ 1000 \* \(ms \|\| 1\)\}\}ms/)
  const css = read('pages/playkit/components/chapter-flip/index.wxss')
  for (const sel of ['.cfp--rise', '.cf--gate .fog', '.cf--gate .fog__n', '.cf--gate .gp__ch', '.cf--gate .bd__on', '.cf__ck, .cf__ct, .cf__cd, .cf__go']) {
    const line = css.split('\n').find((l) => l.startsWith(sel + ' {'))
    const tr = /transition:([^;]+)/.exec(line)[1]
    assert.ok(!/(?<![\w.(-])\d*\.?\d+s\b(?! \* var)/.test(tr.replace(/calc\([^)]*\)/g, '')), sel + ' 的时长都套了 --ms')
  }
})
