'use strict'
// 一整局带着画布走一遍，再离开。照快手机、真路线算：骰子不降档，站都有坐标（编的），当前页拿得到，最后一颗停住就把站交给路线图。
const SCALE = require('../../../utils/canvas-scale.js'); SCALE.pace = () => ({ frame() {}, rest() {} })   // 假环境走得慢，不改会一路降到两倍，账就小了
const { visit, legs, LEGS } = require('../story-page/screens.js'), { sleep } = require('../story-page/kit.js'), { createBook } = require('./book.js'), { watch } = require('./nodes.js'), { component } = require('../story-page/mount.js')
const SCREEN = { getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844, screenHeight: 844, statusBarHeight: 47, pixelRatio: 3, safeArea: { top: 47, bottom: 810 } }) }   // iPhone 12 那么大
const spots = (d) => d.nodes.forEach((n, i) => Object.assign(n, { latitude: 0.001 + i * 0.0009, longitude: 0.001 + (i % 3) * 0.0011 }))
const sceneOf = (w) => { const s = w.stage.c && w.stage.c._s; return s && s.scene === 'duel' && s.kind === 'end' ? '最后一掷' : w.scene || '' }
const owed = []   // 一直不还的那块：走完再放，不然进程收不了
/** 最后一掷的画布晚 ms 才还；Infinity 一直不还 */
function slow(ms) {
  const was = component.before; component.before = (name, k) => {
    if (was) was(name, k); if (name !== 'run-duel') return
    const free = k._free, late = (f) => function () { if (!f) return; if ((k.data.data || {}).kind !== 'end' || !k._s) { f.call(k); return } if (!k._late) { k._late = true; if (ms < Infinity) setTimeout(() => free.call(k), ms); else owed.push(() => free.call(k)) } }
    k._free = late(free); k._strip = late(k._strip)   // 让画布的两处：收到一半先让、收完全放
  }
}
/** 切到后台：每个组件的 pageLifetimes.hide 都叫一遍 */
function hide(c) { if (!c) return; if (c.page && c.page.hide) c.page.hide(); Object.values(c.kids).forEach(hide) }
/** 走到哪一步、然后离开；回账本上还剩的 */
async function play(style, book, names = Object.keys(LEGS).filter((n) => n !== 'plain'), o = {}) {
  book.scene('')
  const w = await visit(Object.assign({ style, dead: true, body: spots, wx: (x) => { book.into(x); watch(book); if (o.late) slow(o.late); Object.assign(x, SCREEN) } }, o), [])
  global.getCurrentPages = () => [w.page]
  if (o.seen) o.seen(w.page)
  // 离开时屏上的画布有两种收法（pages/playrun/core/canvas.js 的 going）：缺省随页面一起收（o.keep），keepGl -1 当场还。这里定死走哪一种，不看走得快慢
  w.page.data.dice.keepGl = o.keep ? 0 : -1; if (o.keep) { const app = getApp(); global.getApp = () => app; app.globalData.playPage = w.page }
  const p = w.page, set = p.setData; p.setData = function (q, cb) { set.call(p, q, cb); book.scene(sceneOf(w)); if (p.data.order === 'read' && p.data.routeFly.show && !p._rode) { p._rode = true; setTimeout(() => { p._rode = false; if (p.data.routeFly.show) p.onRouteFlyGo() }, 2000) } }   // 站有坐标，章和章之间会飞一段：玩家点过去
  try { await legs(w, names); if (o.hide) { p.onHide(); hide(w.stage.c); await sleep(60) } } finally { p.onUnload(); w.close(); if (w.stage.c) w.stage.c.gone(); owed.splice(0).forEach((f) => f()); await sleep(150) }
  return book.left()
}
module.exports = { play, createBook, watch, LEGS }
