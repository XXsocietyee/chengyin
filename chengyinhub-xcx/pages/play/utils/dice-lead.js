'use strict'
// 章首那张「这一章去哪」的卡（业主 12-26）：一翻开这一章就知道往哪走，边走边读，读完人也到了。
// 画的是 story-stop 那张地图卡。一章只挑一次，挑中了就不换，做完、翻成前一章都还在原处，高矮不变。没开掷骰的不会走到这里。
//   data.dice.leads  { 章号: { id, k, name, addr, map 路线小图, room 图的位置留着, hold 图没画好先不露, lead, done } }
const next = require('./dice-next.js'), { haversine } = require('../../../utils/geo.js'), { stillScale } = require('../../../utils/canvas-scale.js')
const { skippedOnly } = require('./run-start-mode.js')
const same = (a, b) => a != null && b != null && String(a) === String(b)
const { placed } = next
const WAIT = 3000      // 图最多等这么久，画不出来就不放图
const SIDE = 27, TALL = 288   // rpx，同 story-stop 的左右边和图高

/** 每一章都要有（业主 12-26）：这一章第一个要走过去的站；没有坐标的看地址；整章都在家做，就写后面第一个要走过去的 */
function pick(d) {
  const ch = d.chapter || {}, all = d.nodes || []
  if (d.isPreview || d.isMock || d.allDone || ch.id == null || ch.ending || ch.opening) return null
  const open = all.filter((n) => !n.done && !n.locked && !skippedOnly(n) && n.name), mine = open.filter((n) => same(n.chapterId, ch.id)), last = all.map((n) => same(n.chapterId, ch.id)).lastIndexOf(true)
  return mine.find(placed) || mine.find((n) => n.address && !n.addressHidden) || (last < 0 ? null : open.find((n) => placed(n) && all.indexOf(n) > last)) || null
}
/** 从哪走过来：前面最后一个有坐标的站 */
function from(d, n) {
  const all = d.nodes || [], i = all.findIndex((x) => same(x.nodeId, n.nodeId))
  return all.slice(0, Math.max(0, i)).filter((x) => placed(x) && !skippedOnly(x)).pop() || null
}
/** 走过去几分钟。有定位按人算，没有就按上一站算；太远的不写 */
function minutes(d, n, loc) {
  const was = from(d, n), at = d.gpsOk && loc && placed(loc) ? loc : was && was.done ? was : null
  const m = at ? Math.ceil(haversine(Number(at.lat), Number(at.lng), Number(n.lat), Number(n.lng)) / next.PACE) : 0
  return m > 60 ? 0 : m
}
function view(d, n, loc, old) {
  const min = n.done ? 0 : minutes(d, n, loc)
  return Object.assign({ map: '', room: placed(n), hold: placed(n) }, old, { nav: placed(n), id: String(n.nodeId), lead: true, done: !!n.done, name: String(n.name), addr: n.addressHidden ? '' : String(n.address || ''), k: n.done ? '去过了' : min ? '走过去 ' + min + ' 分钟' : '这一章去' })
}

const methods = {
  _leadLay() {
    const d = this.data, x = d.dice, ch = (d.chapter || {}).id
    if (!x || !x.on || this._playDisposed || this._chapterReadCursor) return
    const leads = Object.assign({}, x.leads), fresh = ch != null && !leads[ch] && pick(d)
    if (fresh) leads[ch] = view(d, fresh, this._loc)
    Object.keys(leads).forEach((k) => { const n = (d.nodes || []).find((q) => same(q.nodeId, leads[k].id)); if (n) leads[k] = view(d, n, this._loc, leads[k]) })
    this._diceSet({ leads })
    if (fresh && placed(fresh)) this._leadPaint(String(ch), fresh)
  },
  /** 路线小图：上一站到这一站，用主题自己的底和线，只画一次 */
  _leadPaint(ch, n) {
    const d = this.data, W = wx.getWindowInfo().windowWidth, w = Math.round(W - SIDE * 2 * W / 750), h = Math.round(TALL * W / 750), was = from(d, n)
    const no = (q) => d.nodes.filter((s) => placed(s) && !skippedOnly(s)).findIndex((s) => same(s.nodeId, q.nodeId)) + 1
    let over = false, cv = null
    const put = (map) => {
      if (over) return
      over = true; clearTimeout(late)
      const all = !this._playDisposed && this.data.dice.leads, was1 = all && all[ch]
      if (was1 && same(was1.id, n.nodeId)) this._diceSet({ leads: Object.assign({}, all, { [ch]: Object.assign({}, was1, { map, room: !!map, hold: false }) }) })
    }, late = setTimeout(put, WAIT, '')
    return Promise.resolve().then(() => require.async('../../playkit/utils/route-still.js')).then((still) => {
      if (over) return ''
      const dpr = stillScale(w, h)
      cv = wx.createOffscreenCanvas({ type: '2d', width: Math.round(w * dpr), height: Math.round(h * dpr) })
      still.drawRoute(cv.getContext('2d'), { w, h, dpr, look: d.dice.look, pal: d.dice.pal, project: true, pad: { top: 34, bottom: 62 }, stops: [was, n].filter(Boolean).map((q) => ({ name: '', no: no(q), lat: q.lat, lng: q.lng, state: q === n ? 'next' : q.done ? 'done' : 'todo' })) })
      return new Promise((ok, bad) => wx.canvasToTempFilePath({ canvas: cv, fileType: 'jpg', quality: 0.9, success: (r) => ok(r && r.tempFilePath), fail: bad }))
    }).then((map) => put(map || ''), () => put('')).then(() => { if (cv) cv.width = cv.height = 0 })
  },
  /** 去这里：微信地图上看位置、带路。看地图：整条路线 */
  _leadAct(e) {
    const { type, payload } = e.detail, n = (this.data.nodes || []).find((q) => same(q.nodeId, (payload || {}).id))
    if (!n || !placed(n)) return
    if (type === 'stop-how') wx.openLocation({ latitude: Number(n.lat), longitude: Number(n.lng), name: n.name || '', address: n.addressHidden ? '' : n.address || '', scale: 17 })
    else if (type === 'stop-map') this.openStoryMap()
  },
}
module.exports = { methods, pick, minutes }
