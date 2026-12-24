'use strict'
// 掷骰的大地图：先看到整条路线，下面一张卡写下一站；点哪一站，卡换成那一站，点空白回到下一站。地图和卡都用页面原来那一套，这里只给数据。
const next = require('./dice-next.js'), { compassView } = require('./flow-walk.js')
const same = (a, b) => a != null && b != null && String(a) === String(b)
const placed = (n) => !!(n && Number(n.lat) && Number(n.lng))
const at = (n) => ({ latitude: Number(n.lat), longitude: Number(n.lng) })

/** 线分三截：走过的实线压暗，这一截亮着带箭头，后面的虚线。样式从页面原来那条线上取 */
function lines(nodes, to, base) {
  const on = nodes.filter(placed), k = on.findIndex((n) => same(n.nodeId, to && to.nodeId)), b = base || {}, hex = String(b.color || '#FFFFFF').slice(0, 7)
  const cut = (i, j, o) => (j > i && i >= 0 ? [Object.assign({}, b, { points: on.slice(i, j + 1).map(at) }, o)] : [])
  const end = on.length - 1, dim = { color: hex + '8C', arrowLine: false }
  if (k < 0) return cut(0, end, on.every((n) => n.done) ? dim : {})
  const old = cut(0, k - 1, dim), leg = cut(k - 1, k, { color: hex, arrowLine: true })
  return old.concat(cut(k, end, { color: hex + 'B3', dottedLine: true, arrowLine: false, borderWidth: 0 }), leg)
}
/** 卡上写什么。没给定位就不写几分钟 */
function card(d, loc, pick) {
  const to = next.station(d) || d.nextNode, n = (pick != null && (d.nodes || []).find((x) => same(x.nodeId, pick))) || to
  if (!n) return null
  const mine = same(n.nodeId, to && to.nodeId), num = ((d.fmNodes || []).find((x) => same(x.nodeId, n.nodeId)) || {}).num
  const c = d.gpsOk && loc && placed(n) ? compassView(loc, n, 0) : {}, v = /^([\d.]+)\s*(公里|千米|km|米|m)/i.exec(c.text || ''), m = v ? Number(v[1]) * (/公里|千米|km/i.test(v[2]) ? 1000 : 1) : 0
  const more = n.done ? '去过了' : c.state === 'here' ? '到了' : m ? '走过去 ' + Math.max(1, Math.ceil(m / next.PACE)) + ' 分钟' : ''
  return { id: String(n.nodeId), k: [mine ? '下一站' : num ? '第 ' + num + ' 站' : '', more].filter(Boolean).join(' · '), name: String(n.name || ''), lat: n.lat, lng: n.lng, address: n.address || '', picked: !mine }
}

function methods() {
  return {
    /** 接住就回 true。一个站都没有坐标的不归它 */
    _diceMapOpen() {
      const d = this.data
      if (!d.dice.on || !(d.nodes || []).some(placed)) return false
      this._mapPick = null; this._flyPlan = null
      const on = d.nodes.filter(placed), mid = (k) => (Math.min(...on.map((n) => Number(n[k]))) + Math.max(...on.map((n) => Number(n[k])))) / 2
      this.setData({ 'dice.map': this._diceMapNow(), 'storyLeg.all': true, storyMap: true, storyMapCenter: { lat: mid('lat'), lng: mid('lng') }, sessionToolsOpen: false })
      this.onDiceFeel({ detail: { name: 'tap' } }); this._flushTrail(true)
      return true
    },
    _diceMapNow() {
      const d = this.data, to = next.station(d) || d.nextNode
      return Object.assign({ to, fit: d.nodes.filter(placed).map(at), lines: lines(d.nodes, to, d.fmPolyline[0]) }, card(d, this._loc, this._mapPick))
    },
    /** 走着走着、换了站：卡和线跟着变，镜头不动 */
    _diceMapSync() {
      if (!this.data.storyMap || !this.data.dice.map) return
      const now = this._diceMapNow()
      if (JSON.stringify(now) !== JSON.stringify(this.data.dice.map)) this.setData({ 'dice.map': now })
    },
    onDiceMapPin(e) { if (!this.data.dice.map) return; this._mapPick = e.detail.nodeId; this._mapPinAt = Date.now(); this.onDiceFeel({ detail: { name: 'tap' } }); this._diceMapSync() },
    /** 点空白。有的机器点站也会跟着报一次空白，刚点过站的不算 */
    onDiceMapBlank() { if (this._mapPick == null || Date.now() - (this._mapPinAt || 0) < 300) return; this._mapPick = null; this._diceMapSync() },
  }
}
module.exports = { methods, lines, card }
