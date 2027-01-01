'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const read = f => fs.readFileSync(path.join(__dirname, '../../..', f), 'utf8')

test('雨：停住后即使旧帧到达也不再写，续画沿用粒子坐标', () => {
  const m = {}, frames = [], paints = []
  let clock = 0
  const owner = {
    requestAnimationFrame(f) { frames.push(f) },
    selectAllComponents: () => [{ setStyle: o => paints.push(o.transform) }],
    selectComponent: () => null
  }
  new Function('module','getDate',read('pages/play/utils/wxs/story-lines.wxs'))(m, () => new Date(clock))
  const tick = ms => { clock += ms; frames.shift()() }
  m.exports.drift('pour', '', owner)
  tick(10); tick(17)
  assert.notEqual(paints[0], paints[1])
  m.exports.hold(true, false, owner)
  tick(1000)
  assert.equal(paints.length, 2)
  assert.equal(frames.length, 0)
  m.exports.hold(false, true, owner)
  tick(0)
  assert.equal(paints[1], paints[2])
  tick(16)
  assert.notEqual(paints[2], paints[3])
})

test('末世 WebView 开关互斥，甲转场前 100ms 和淡完后 400ms，退页取消', t => {
  t.mock.timers.enable({apis:['setTimeout']})
  const tick = n => t.mock.timers.tick(n)
  const lab = require('../../../subpackagePass/play/utils/s337')
  const p = { renderer:'webview', data:{ dice:{on:true,look:'survival',scene:'story'}, wfxKind:'rain' },
    setData(o, f) { Object.assign(this.data,o); f?.() } }
  let n = 1, count = 0, env = 'release'
  global.wx = { getAccountInfoSync:()=>({miniProgram:{envVersion:env}}),
    showActionSheet({success}) { success({tapIndex:n}) }, showToast(){} }
  t.after(()=>{delete global.wx})
  lab.choose.call(p)
  assert.equal(p.data.s337, undefined)
  env = 'trial'
  p.renderer = 'skyline'; lab.choose.call(p)
  assert.equal(p.data.s337, undefined)
  p.renderer = 'webview'; lab.choose.call(p)
  assert.equal(p.data.s337,1)
  const open = () => count++
  p._rain.before('pet',490,open)
  assert.equal(p.data.rainHeld,true)
  tick(99); assert.equal(count,0)
  tick(1); assert.equal(count,1)
  tick(889); assert.equal(p.data.rainHeld,true)
  tick(1); assert.equal(p.data.rainHeld,false)
  p._rain.before('bag',450,open); p._rain.cancel()
  tick(1000); assert.equal(count,1)
  for (n of [2,3,0]) {
    lab.choose.call(p)
    assert.equal(p.data.s337,n)
    assert.ok(!p._rain)
    assert.ok(!p.data.rainHeld)
  }
})
