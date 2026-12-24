'use strict'
const { stillScale } = require('../../../utils/canvas-scale.js')
const LONG = 8000   // 路线卡画到这么久还没好，这一页就不出

const load = (cv, src) => new Promise((give) => {
  if (!src) { give(null); return }
  const im = cv.createImage()
  im.onload = () => give(im); im.onerror = () => give(null); im.src = src
})
const local = (url) => (/^https?:/i.test(url || '') ? new Promise((give) => wx.getImageInfo({ src: url, success: (i) => give(i.path), fail: () => give('') })) : Promise.resolve(url || ''))

/** 护照里那张路线卡：只有地图、路线和站，和大地图、分完点那张同一份画法。离屏画好回本机路径；画不成回空，那一页就不出 */
const CARD = { w: 400, h: 440, pad: { top: 58, bottom: 62 } }   // 上下多画的那截地给书页裁
const PIN = 20   // 一站的牌子连勾带杆，离圆心最远多少
const kept = {}   // 哪张图上每一站在哪，按地址记着；一次只有一两张
/** 图读好了，把每一站在哪挂上去，摆的时候好让开边和中缝（../route-seat.js） */
function mark(im, url) { if (im && kept[url]) im.spots = kept[url]; return im }
function cardOf(page, q = page.data.dice) {
  const late = new Promise((give) => setTimeout(() => give(''), LONG)), { w, h, pad } = CARD
  const paint = Promise.resolve().then(() => require.async('../../../pages/playkit/utils/route-still.js')).then((still) => {
    const { nodes } = page.data, road = (nodes || []).filter((n) => !n.skipped), far = page._flyUnder().far || {}
    if (!road.length) return ''
    const dpr = stillScale(w, h), cv = wx.createOffscreenCanvas({ type: '2d', width: Math.round(w * dpr), height: Math.round(h * dpr) })
    return local(far.src || far.tiny).then((p) => load(cv, p)).then((bg) => {
      const { spots } = still.drawRoute(cv.getContext('2d'), { w, h, dpr, look: q.look, pal: q.pal, stops: road.map((n) => ({ name: String(n.name || ''), state: n.done ? 'done' : 'todo' })), bg, pad })
      return new Promise((give) => wx.canvasToTempFilePath({ canvas: cv, fileType: 'jpg', quality: 0.92, success: (r) => { kept[r.tempFilePath] = spots.map((p) => ({ x: p.x / w, y: p.y / h, r: PIN / w })); give(r.tempFilePath) }, fail: () => give(''), complete: () => { if (bg) bg.src = '' } }))
    }).then((url) => { cv.width = cv.height = 0; return url })
  }).catch(() => '')
  return Promise.race([paint, late])
}
module.exports = { cardOf, mark }
