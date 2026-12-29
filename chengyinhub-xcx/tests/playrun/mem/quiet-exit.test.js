'use strict'
// 只保留交给外面的函数，既不保留页面，也不把选择器、组件或模拟钟当原生引用。
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { queryObjects } = require('node:v8')
const Module = require('node:module')
const H = require('../../helpers/route-playthrough-page.js')

function query(keep) {
  return () => {
    const q = {
      in() { return q }, select() { return q }, selectAll() { return q },
      boundingClientRect(fn) { if (fn) keep.push(fn); return q },
      exec(fn) { if (fn) keep.push(fn) },
    }
    return q
  }
}

function packages(keep, name) {
  const compile = Module.prototype._compile
  global.holdPack = id => id.endsWith(name)
    ? new Promise(resolve => keep.push(resolve))
    : Promise.resolve({})
  Module.prototype._compile = function (src, file) {
    if (/\/play\/utils\/(play-boot|dice-run)\.js$/.test(file)) src = 'require.async = global.holdPack;\n' + src
    return compile.call(this, src, file)
  }
  try { return H.loadPageConfig() } finally { Module.prototype._compile = compile; delete global.holdPack }
}

const app = () => ({ globalData: {}, getAuthorization: () => '', getUserID: () => 1 })
function visit(kind, keep, Marker, clock) {
  H.installGlobals()
  global.getApp = app
  const config = packages(keep, kind)
  const p = H.makePage(config, { topicId: 1 })
  p.marker = new Marker()
  const nextNode = { nodeId: 2, name: '乙' }
  Object.assign(p.data, { reducedMotion: false, lookOn: true, chapterFull: true, chapter: { id: 1 }, chapterParas: [{ kind: 'text', text: '甲', in: true }], nextNode, nodes: [nextNode] })
  p.data.dice.on = true
  p.data.dice.look = 'survival'
  p.data.dice.scene = 'story'
  wx.createSelectorQuery = query(keep)
  if (kind === '正文') {
    config.measureChapter.call(p)
    clock.tick(121)
  } else if (kind === '章名') {
    p._orderSpot(() => {}, 100)
    clock.tick(200)
  } else if (kind === '宠物边界' || kind === '上下沿') {
    if (kind === '宠物边界') p.selectComponent = () => ({ selectComponent: () => ({ createSelectorQuery: query(keep) }) })
    p._diceLook = require('../../../pages/playrun/story/look.js').createLook({ world: {}, page: p })
    p._diceLook.view()
    clock.tick(81)
    if (kind === '宠物边界') keep.shift()([])
  } else if (kind === '站点' || kind === '章首') {
    p.createIntersectionObserver = () => ({
      relativeToViewport() { return this },
      observe(sel, fn) { if (sel === (kind === '站点' ? '#nextSeat' : '#diceLead')) keep.push(fn) },
      disconnect() {},
    })
    if (kind === '站点') p._seatLay()
    else {
      const lead = require('../../../pages/play/utils/dice-lead.js')
      p.data.dice.leads = { 1: { id: nextNode.nodeId, pin: {} } }
      p._next = lead.track(p, () => {})
      p._next.track()
    }
  } else if (kind === '倾斜') {
    wx.onDeviceMotionChange = f => keep.push(f)
    wx.startDeviceMotionListening = () => {}
    p._tiltStart()
  } else if (kind === 'fonts.js') {
    p.data.dice.on = false
    p._diceFetch = () => {}
    p._diceBoot({ diceRun: { enabled: true } })
  } else if (kind === '返回') {
    global.getCurrentPages = () => [{}, {}]
    wx.navigateBack = () => {}
    const wait = global.setTimeout
    global.setTimeout = (f, ms) => { if (ms === 700) keep.push(f); return wait(f, ms) }
    try { p.goBackDetail() } finally { global.setTimeout = wait }
  }
  assert.ok(keep.length > 0, kind + ' 未注册')
  p.onUnload()
}

for (const kind of ['正文', '章名', '上下沿', '宠物边界', '站点', '章首', '倾斜', 'reading-motion.js', 'fonts.js', '返回']) {
  test('退页时断开尚未送达的回调 · ' + kind, async t => {
    class Marker {}
    const keep = []
    t.mock.timers.enable({ apis: ['Date', 'setTimeout', 'setInterval'], now: 10000 })
    visit(kind, keep, Marker, t.mock.timers)
    t.mock.timers.reset()
    await new Promise(resolve => setImmediate(resolve))
    assert.equal(queryObjects(Marker), 0, '外面仍可经回调找到已退页面')
    for (const reply of keep) reply({ loadFonts() { assert.fail('退页后加载字体') } })
    await new Promise(resolve => setImmediate(resolve))
    assert.equal(queryObjects(Marker), 0)
  })
}
