'use strict'
const { cityBgFor } = require('./city-bg.js')
// 等骰子的分包时屏上那一层：这个主题自己的底，慢慢地荡，雨雪和星照落。画底图的 story/backdrop.js 也在那个分包里，这时用不上，只好自己画一张。
// 减弱动态：有底，不荡。骰子一出来就停。
const SOON = 300     // 分包很快就到的，不画
const LEG = 6000     // 荡一趟多久
const POSE = ['translate(-14px,-12px) scale(1.1)', 'translate(14px,12px) scale(1.1)']

let last = { key: '', url: '' }   // 画过的那张，再进来直接用

/** 骰子还没出来，正停在开局这一步 */
const waiting = (page) => !page._playDisposed && page.data.dice.on && page.data.order === 'dice' && page.data.dice.scene === 'boot'

function paint(page, world, then) {
  const own = page._look, look = own && !own.legacy && own.style ? own : { style: 'STARDUST', palette: 'DEFAULT' }
  if (look.style === 'CYBER') { then(cityBgFor(look, 0)); return }   // 场景图也在那个分包里，先垫街景；不用主题封面
  if (!world.handles(look)) return
  const key = [look.style, look.palette, page._chapterWeather()].join()
  if (last.key === key) { then(last.url); return }
  const { windowWidth: W, windowHeight: H } = wx.getWindowInfo(), canvas = wx.createOffscreenCanvas({ type: '2d', width: W, height: H })
  const c = canvas.getContext('2d'), w = world.create(look, W, H, { canvas, weather: page._chapterWeather() })
  const free = () => { world.free(w); canvas.width = canvas.height = 0 }
  if (world.backdrop(w, c) === false) { free(); return }
  world.draw(w, c, Date.now(), true)
  wx.canvasToTempFilePath({ canvas, fileType: 'jpg', quality: 0.86, success: (r) => { free(); last = { key, url: r.tempFilePath }; then(r.tempFilePath) }, fail: free })
}

function begin(page, world) {
  end(page)
  const sway = (img, i) => {
    if (!waiting(page)) return
    const still = page.data.reducedMotion
    page._diceSet({ hold: { img, css: 'opacity:' + (i || still ? 1 : 0) + ';transform:' + POSE[i % 2] } })   // 先摆好再淡进来
    if (!still) page._diceHoldT = setTimeout(() => sway(img, i + 1), i ? LEG : 50)
  }
  page._diceHoldT = setTimeout(() => {
    if (page._dice || !waiting(page)) return
    page._wxSyncAt = 0; page._syncChapterWx(Date.now())
    try { paint(page, world, (img) => sway(img, 0)) } catch (e) { /* 画不出来：留外观的底色 */ }
  }, SOON)
}
function end(page) { if (page._diceHoldT) clearTimeout(page._diceHoldT); page._diceHoldT = null }

module.exports = { begin, end }
