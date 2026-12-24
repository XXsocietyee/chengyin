'use strict'
// 一整局带着画布走一遍，再离开。
const { visit, legs, LEGS } = require('../story-page/screens.js'), { sleep } = require('../story-page/kit.js'), { createBook } = require('./book.js'), { watch } = require('./nodes.js')
const SCREEN = { getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844, screenHeight: 844, statusBarHeight: 47, pixelRatio: 3, safeArea: { top: 47, bottom: 810 } }) }   // iPhone 12 那么大
/** 切到后台：每个组件的 pageLifetimes.hide 都叫一遍 */
function hide(c) { if (!c) return; if (c.page && c.page.hide) c.page.hide(); Object.values(c.kids).forEach(hide) }
/** 走到哪一步、然后离开；回账本上还剩的 */
async function play(style, book, names = Object.keys(LEGS).filter((n) => n !== 'plain'), o = {}) {
  book.scene('')
  const w = await visit(Object.assign({ style, dead: true, wx: (x) => { book.into(x); watch(book); Object.assign(x, SCREEN) } }, o), [])
  if (o.seen) o.seen(w.page)
  // 离开时屏上的画布有两种收法（pages/playrun/core/canvas.js 的 going）：缺省随页面一起收（o.keep），keepGl -1 当场还。这里定死走哪一种，不看走得快慢
  w.page.data.dice.keepGl = o.keep ? 0 : -1; if (o.keep) { const app = getApp(); global.getApp = () => app; app.globalData.playPage = w.page }
  const p = w.page, set = p.setData; p.setData = function (q, cb) { set.call(p, q, cb); book.scene(w.scene || '') }
  try { await legs(w, names); if (o.hide) { p.onHide(); hide(w.stage.c); await sleep(60) } } finally { p.onUnload(); w.close(); if (w.stage.c) w.stage.c.gone(); await sleep(150) }
  return book.left()
}
module.exports = { play, createBook, watch, LEGS }
