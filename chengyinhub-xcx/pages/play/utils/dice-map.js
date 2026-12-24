'use strict'
// 掷骰的大地图（整条线都没有坐标的，换成画的一张路线图）：先看到整条路线，下面一张卡写下一站；点哪一站，卡换成那一站，点空白回到下一站。地图和卡都用页面原来那一套，这里只给数据。
const next = require('./dice-next.js'), { compassView } = require('./flow-walk.js'), { stillScale } = require('../../../utils/canvas-scale.js')
const same = (a, b) => a != null && b != null && String(a) === String(b)
const placed = (n) => !!(n && Number(n.lat) && Number(n.lng))
const at = (n) => ({ latitude: Number(n.lat), longitude: Number(n.lng) })

/** 线分三截：走过的实线压暗，这一截亮着带箭头，后面的虚线。样式从页面原来那条线上取 */
function lines(nodes, to, base) {
  const on = nodes.filter(placed), k = on.findIndex((n) => same(n.nodeId, to && to.nodeId)), b = base || {}, hex = String(b.color || '#FFFFFF').slice(0, 7) /* ds-ok 没给颜色时的兜底，画布取色用不了变量 */
  const cut = (i, j, o) => (j > i && i >= 0 ? [Object.assign({}, b, { points: on.slice(i, j + 1).map(at) }, o)] : [])
  const end = on.length - 1, dim = { color: hex + '8C', arrowLine: false }
  if (k < 0) return cut(0, end, on.every((n) => n.done) ? dim : {})
  const old = cut(0, k - 1, dim), leg = cut(k - 1, k, { color: hex, arrowLine: true })
  return old.concat(cut(k, end, { color: hex + 'B3', dottedLine: true, arrowLine: false, borderWidth: 0 }), leg)
}
/** 没有坐标的那张图上有哪几站，走没走过 */
const walk = (d, to) => d.nodes.map((n) => ({ name: String(n.name || ''), state: n.done ? 'done' : same(n.nodeId, to && to.nodeId) ? 'next' : 'todo' }))
/** 卡上写什么。没给定位就不写几分钟 */
function card(d, loc, pick) {
  const to = next.station(d) || d.nextNode, n = (pick != null && (d.nodes || []).find((x) => same(x.nodeId, pick))) || to
  if (!n) return null
  const mine = same(n.nodeId, to && to.nodeId), num = d.nodes.some(placed) ? ((d.fmNodes || []).find((x) => same(x.nodeId, n.nodeId)) || {}).num : d.nodes.findIndex((x) => same(x.nodeId, n.nodeId)) + 1
  const c = d.gpsOk && loc && placed(n) ? compassView(loc, n, 0) : {}, v = /^([\d.]+)\s*(公里|千米|km|米|m)/i.exec(c.text || ''), m = v ? Number(v[1]) * (/公里|千米|km/i.test(v[2]) ? 1000 : 1) : 0
  const more = n.done ? '去过了' : c.state === 'here' ? '到了' : m ? '走过去 ' + Math.max(1, Math.ceil(m / next.PACE)) + ' 分钟' : ''
  return { id: String(n.nodeId), k: [mine ? '下一站' : num ? '第 ' + num + ' 站' : '', more].filter(Boolean).join(' · '), name: String(n.name || ''), lat: n.lat, lng: n.lng, address: n.address || '', picked: !mine }
}

const image = (cv, src) => new Promise((ok) => { if (!src) { ok(null); return } const im = cv.createImage(); im.onload = () => ok(im); im.onerror = () => ok(null); im.src = src })

function methods() {
  // 先写成 const 再返回：动作清单只扫模块里 `const X = {` 的键，直接 return 的点击处理它找不到
  const api = {
    /** 接住就回 true */
    _diceMapOpen() {
      const d = this.data
      if (!d.dice.on || !(d.nodes || []).length) return false
      if (!d.nodes.some(placed)) { this._diceFlatOpen(); return true }
      this._mapPick = null; this._flyPlan = null
      const on = d.nodes.filter(placed), mid = (k) => (Math.min(...on.map((n) => Number(n[k]))) + Math.max(...on.map((n) => Number(n[k])))) / 2
      this.setData({ 'dice.map': this._diceMapNow(), 'storyLeg.all': true, storyMap: true, storyMapCenter: { lat: mid('lat'), lng: mid('lng') }, sessionToolsOpen: false })
      this.onDiceFeel({ detail: { name: 'tap' } }); this._flushTrail(true)
      return true
    },
    /** 先把底色和卡给出来，图画好了再盖上 */
    _diceFlatOpen() {
      this._mapPick = null; this._flyPlan = null
      this.setData({ 'dice.map': this._diceMapNow(), storyMap: true, sessionToolsOpen: false }); this.onDiceFeel({ detail: { name: 'tap' } }); this._diceFlatPaint()
    },
    /** 走过的站变了才重画；画不出来就退回原来那张卡片 */
    _diceFlatPaint() {
      const d = this.data, stops = walk(d, next.station(d) || d.nextNode), key = JSON.stringify([stops, d.dice.look, d.dice.pal])
      if (key === this._flatKey) return
      this._flatKey = key
      const { windowWidth: w, windowHeight: h } = wx.getWindowInfo(), dpr = stillScale(w, h), far = this._flyUnder().far || {}, live = () => !this._playDisposed && this._flatKey === key
      const id = (s) => String(d.nodes[s.i].nodeId), box = (s) => `left:${s.x - s.r}px;top:${s.y - s.r}px;width:${s.r * 2}px;height:${s.r * 2}px`
      require.async('../../playkit/utils/route-still.js').then((still) => {
        let pic = null; const cv = wx.createOffscreenCanvas({ type: '2d', width: Math.round(w * dpr), height: Math.round(h * dpr) }), free = () => { cv.width = cv.height = 0; if (pic) pic.src = '' }
        return image(cv, far.src || far.tiny).then((bg) => {
          pic = bg   // 导出完连图一起放
          const { spots } = still.drawRoute(cv.getContext('2d'), { w, h, dpr, look: d.dice.look, pal: d.dice.pal, stops, bg, pad: { top: d.chrome.contentTop + 48, bottom: 200 } })
          return new Promise((ok, no) => wx.canvasToTempFilePath({ canvas: cv, fileType: 'jpg', quality: 0.92, success: (r) => ok(r.tempFilePath), fail: no }))
            .then((art) => { if (live()) { this._flat = { art, spots: spots.map((s) => ({ id: id(s), name: stops[s.i].name, css: box(s) })) }; this._diceMapSync() } })
        }).then(free, (e) => { free(); throw e })
      }).catch(() => { console.error('[dice-map] 路线图没画出来'); if (!live()) return; this._flatKey = ''; if (this.data.dice.map && !this._flat) { this.closeStoryMap(); this.openMapPopup() } })
    },
    _diceMapNow() {
      const d = this.data, to = next.station(d) || d.nextNode
      if (!d.nodes.some(placed)) return Object.assign({ flat: true }, this._flat, card(d, this._loc, this._mapPick))
      return Object.assign({ to, fit: d.nodes.filter(placed).map(at), lines: lines(d.nodes, to, d.fmPolyline[0]) }, card(d, this._loc, this._mapPick))
    },
    /** 走着走着、换了站：卡和线跟着变，镜头不动 */
    _diceMapSync() {
      if (!this.data.storyMap || !this.data.dice.map) return
      if (this.data.dice.map.flat) this._diceFlatPaint()
      const now = this._diceMapNow()
      if (JSON.stringify(now) !== JSON.stringify(this.data.dice.map)) this.setData({ 'dice.map': now })
    },
    _mapPin(e) { if (!this.data.dice.map) return; this._mapPick = e.detail.nodeId || e.currentTarget.dataset.id; this._mapPinAt = Date.now(); this.onDiceFeel({ detail: { name: 'tap' } }); this._diceMapSync() },
    /** 点空白。有的机器点站也会跟着报一次空白，刚点过站的不算 */
    _mapBlank() { if (this._mapPick == null || Date.now() - (this._mapPinAt || 0) < 300) return; this._mapPick = null; this._diceMapSync() },
  }
  return api
}
module.exports = { methods, lines, card }
