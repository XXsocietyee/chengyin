'use strict'
// 掷骰的大地图（无坐标或断网时画路线图）：先看到整条路线，下面一张卡写下一站；点哪一站，卡换成那一站，点空白回到下一站。地图和卡都用页面原来那一套，这里只给数据。
const next = require('./dice-next.js'), { compassView } = require('./flow-walk.js'), { stillScale } = require('../../../utils/canvas-scale.js')
const same = (a, b) => a != null && b != null && String(a) === String(b)
const { placed } = next
const { isStaleFix } = require('./play-location-once.js')
const { skippedOnly } = require('./run-start-mode.js')
const visited = (n) => n.done && !skippedOnly(n)
function targetOf(d) {
  const to = next.station(d) || d.nextNode
  if (!to) return null
  const node = (d.nodes || []).find((n) => same(n.nodeId, to.nodeId)) || to
  return skippedOnly(node) || node.locked ? null : to
}
// 原生大地图读 fmNodes，宿主会把跳过也标为 completed。只调整图钉，不改原站点。
function pins(d) {
  const skipped = new Set(d.nodes.filter(skippedOnly).map((n) => String(n.nodeId)))
  const reset = (n) => n.state === 'completed' && skipped.has(String(n.nodeId))
  if (!skipped.size || !(d.fmNodes || []).some(reset)) return {}
  return { fmNodes: d.fmNodes.map((n) => reset(n) ? { ...n, state: 'restricted' } : n) }
}
// 原生地图断网、样式未就绪或没有有效站位时，仍能展开和收回。
const flat = (d) => d.netOff || d.fmStyleReady === false || !d.nodes.some(placed) || d.nodes.some((n) => n.lat && n.lng && !placed(n))
const at = (n) => ({ latitude: Number(n.lat), longitude: Number(n.lng) })

/** 线分三截：走过的实线压暗，这一截亮着带箭头，后面的虚线。样式从页面原来那条线上取 */
function lines(nodes, to, base) {
  const on = nodes.filter((n) => placed(n) && !skippedOnly(n)), k = on.findIndex((n) => same(n.nodeId, to && to.nodeId)), b = base || {}, hex = String(b.color || '#FFFFFF').slice(0, 7) /* ds-ok 没给颜色时的兜底，画布取色用不了变量 */
  const cut = (i, j, o) => (j > i && i >= 0 ? [Object.assign({}, b, { points: on.slice(i, j + 1).map(at) }, o)] : [])
  const end = on.length - 1, dim = { color: hex + '8C', arrowLine: false }
  if (k < 0) return cut(0, end, on.every((n) => n.done) ? dim : {})
  const old = cut(0, k - 1, dim), leg = cut(k - 1, k, { color: hex, arrowLine: true })
  return old.concat(cut(k, end, { color: hex + 'B3', dottedLine: true, arrowLine: false, borderWidth: 0 }), leg)
}
/** 未到站只标序号，当前导航目标保留站名 */
const visible = (n, to) => !skippedOnly(n) && !n.locked && (n.done || (to && !to.ahead && same(n.nodeId, to.nodeId)))
const walk = (d, to) => d.nodes.map((n) => ({ id: String(n.nodeId), lat: n.lat, lng: n.lng, name: visible(n, to) ? String(n.name || '') : '', state: visited(n) ? 'done' : same(n.nodeId, to && to.nodeId) ? 'next' : 'todo' }))
/** 卡上写什么。没给定位就不写几分钟 */
function card(d, loc, pick) {
  const to = targetOf(d), n = (pick != null && (d.nodes || []).find((x) => same(x.nodeId, pick))) || to
  if (!n) return null
  const mine = same(n.nodeId, to && to.nodeId), num = d.nodes.some(placed) ? ((d.fmNodes || []).find((x) => same(x.nodeId, n.nodeId)) || {}).num : d.nodes.findIndex((x) => same(x.nodeId, n.nodeId)) + 1
  const c = d.gpsOk && loc && placed(n) ? compassView(loc, n, 0) : {}, v = /^([\d.]+)\s*(公里|千米|km|米|m)/i.exec(c.text || ''), m = v ? Number(v[1]) * (/公里|千米|km/i.test(v[2]) ? 1000 : 1) : 0
  const skipped = skippedOnly(n), more = skipped ? '' : n.done ? '去过了' : c.state === 'here' ? '到了' : m ? '走过去 ' + Math.max(1, Math.ceil(m / next.PACE)) + ' 分钟' : ''
  const show = visible(n, to), nav = placed(n) && (show || (mine && to.ahead))
  return { id: String(n.nodeId), k: [mine ? '下一站' : num ? '第 ' + num + ' 站' : '', more].filter(Boolean).join(' · '), name: skipped ? '已跳过' : show ? String(n.name || '') : '未到站', lat: nav ? n.lat : null, lng: nav ? n.lng : null, address: show ? n.address || '' : '', picked: !mine }
}

// 远景超时就用主题底色。分包或导出不回调时也要放掉画布，允许重新打开。
function within(p, ms, fallback) {
  let timer
  return Promise.race([p, new Promise((ok) => { timer = setTimeout(() => ok(fallback), ms) })]).finally(() => clearTimeout(timer))
}

// 只投影当前这一段已经显示的宠物。地图拖动中不沿用上一帧的屏幕坐标。
function road(page) {
  const d = page.data, x = d.dice
  if (!d.storyMap || !x.on || x.map?.flat || d.carol || !d.gpsOk || d.gpsLowAcc || d.netOff || d.diceReview ||
    page._playLocationDeclined || !page._loc?.capturedAt || isStaleFix(page._loc) ||
    page._themeHidden || page._playDisposed || page._chapterReadCursor || page._roadMoving ||
    page._isPlayAccountCurrent && !page._isPlayAccountCurrent()) return
  const m = x.leads?.[d.chapter?.id], to = next.station(d)
  if (m?.petLook && to && !to.ahead && same(to.nodeId, m.id)) return m
}

function methods() {
  // 先写成 const 再返回：动作清单只扫模块里 `const X = {` 的键，直接 return 的点击处理它找不到
  const api = {
    /** 接住就回 true */
    _diceMapOpen() {
      const d = this.data
      if (!d.dice.on || !(d.nodes || []).length) return false
      if (flat(d)) { this._diceFlatOpen(); return true }
      this._mapPick = null; this._flyPlan = null; this._roadMoving = false
      const on = d.nodes.filter(placed), mid = (k) => (Math.min(...on.map((n) => Number(n[k]))) + Math.max(...on.map((n) => Number(n[k])))) / 2
      this.setData({ ...pins(d), 'dice.pin': null, 'dice.map': this._diceMapNow(), 'storyLeg.all': true, storyMap: true, storyMapCenter: { lat: mid('lat'), lng: mid('lng') }, sessionToolsOpen: false })
      this.onDiceFeel({ detail: { name: 'tap' } }); this._flushTrail(true)
      return true
    },
    onRoadRegion(e) {
      const d = this.data
      if (!d.storyMap || !d.dice?.on || this._playDisposed) return
      if (e?.detail?.phase) this._roadMoving = e.detail.phase === 'begin'
      const m = road(this), job = this._roadJob = {}
      const clear = () => {
        if (this._roadJob === job && !this._playDisposed && d.storyMap && d.dice.pin) this.setData({ 'dice.pin': null })
      }
      if (!m) return clear()
      const pet = m.petLook
      try {
        const ctx = this.selectComponent('#storyMap')?.getMapContext()
        if (!ctx?.toScreenLocation) return clear()
        ctx.toScreenLocation({ latitude: pet.lat, longitude: pet.lng, fail: clear, success: ({ x, y }) => {
          if (job !== this._roadJob) return
          if (road(this) !== m) return clear()
          if (!Number.isFinite(x) || !Number.isFinite(y)) return clear()
          const item = m.arrived && m.carrying, k = 68 / pet.h
          const pin = { x, y, id: m.id, jump: m.leadJump && !d.reducedMotion, url: pet.url, item: pet.item,
            pickup: item ? item.id : null, label: item ? '收下' + item.name : m.leadText,
            w: pet.w * k, left: -pet.x * k, top: -pet.y * k }
          if (JSON.stringify(pin) !== JSON.stringify(d.dice.pin)) this.setData({ 'dice.pin': pin })
        } })
      } catch (_) { clear() }
    },
    onRoadTake(e) {
      const m = road(this), { nodeid, pickup } = e.currentTarget.dataset
      if (!m?.arrived || !same(this.data.dice.pin?.id, nodeid) || !same(m.id, nodeid) || !same(m.carrying?.id, pickup)) return
      this.closeStoryMap()
      this.onDiceLead({ currentTarget: { dataset: { nodeid, ch: m.ch, pickup } } })
    },
    /** 先把底色和卡给出来，图画好了再盖上 */
    _diceFlatOpen() {
      this._mapPick = null; this._flyPlan = null
      this.setData({ 'dice.map': this._diceMapNow(), storyMap: true, sessionToolsOpen: false }); this.onDiceFeel({ detail: { name: 'tap' } })
    },
    /** 走过的站变了才重画；画不出来就退回原来那张卡片 */
    async _diceFlatPaint(stops) {
      const d = this.data, { windowWidth: w, windowHeight: h } = wx.getWindowInfo(), top = ((d.chrome || {}).contentTop || 0) + 48
      const key = JSON.stringify([d.topicId, stops, d.dice.look, d.dice.pal, w, h, top])
      if (key === this._flatKey) return
      this._flatJob?.free()
      this._flatKey = key; this._flat = null
      const job = this._flatJob = {}, live = () => !this._playDisposed && this._flatJob === job && this._flatKey === key
      const box = (s) => `left:${s.x - s.r}px;top:${s.y - s.r}px;width:${s.r * 2}px;height:${s.r * 2}px`
      let cv, pic, finish
      job.free = () => {
        if (this._flatJob === job) this._flatJob = null
        if (finish) finish(null)
        if (pic) { pic.onload = pic.onerror = null; pic.src = ''; pic = null }
        if (cv) { cv.width = cv.height = 0; cv = null }
      }
      try {
        const still = await within(Promise.resolve().then(() => require.async('../../playkit/utils/route-still.js')), 5000)
        if (!live()) return
        if (!still) throw new Error('route-still')
        const dpr = stillScale(w, h), far = this._flyUnder().far || {}, src = far.src || far.tiny
        cv = wx.createOffscreenCanvas({ type: '2d', width: Math.round(w * dpr), height: Math.round(h * dpr) })
        const bg = src ? await within(new Promise((ok) => {
          finish = ok
          pic = cv.createImage(); pic.onload = () => ok(pic); pic.onerror = () => ok(null); pic.src = src
        }), 1500, null) : null
        if (!live()) return
        const { spots } = still.drawRoute(cv.getContext('2d'), { w, h, dpr, look: d.dice.look, pal: d.dice.pal, project: true, stops, bg, pad: { top, bottom: 200 } })
        const art = await within(new Promise((ok, no) => {
          finish = ok
          wx.canvasToTempFilePath({ canvas: cv, fileType: 'jpg', quality: 0.92, success: (r) => ok(r && r.tempFilePath), fail: no })
        }), 3000)
        if (!live()) return
        if (!art) throw new Error('route-export')
        this._flat = { art, spots: spots.map((s) => ({ id: stops[s.i].id, name: stops[s.i].name, css: box(s) })) }
        this._diceMapSync()
      } catch (e) {
        if (!live()) return
        this._flatKey = ''
        if (this.data.storyMap && (this.data.dice.map || {}).flat) {
          this.closeStoryMap()
          if (!(d.chapterGate || {}).held) this.openMapPopup()
        }
      } finally {
        job.free()
      }
    },
    _diceMapNow(keepFlat) {
      const d = this.data, to = targetOf(d)
      if (keepFlat || flat(d)) {
        this._diceFlatPaint(walk(d, to))
        return Object.assign({ flat: true }, this._flat, card(d, this._loc, this._mapPick))
      }
      this._flatJob?.free()
      this._flatKey = ''; this._flat = null
      const target = placed(to) ? { nodeId: to.nodeId, lat: to.lat, lng: to.lng } : null
      return Object.assign({ to: target, fit: d.nodes.filter(placed).map(at), lines: lines(d.nodes, to, (d.fmPolyline || [])[0]) }, card(d, this._loc, this._mapPick))
    },
    /** 走着走着、换了站：卡和线跟着变，镜头不动 */
    _diceMapSync() {
      if (!this.data.storyMap || !this.data.dice.map) return
      const now = this._diceMapNow(this.data.dice.map.flat)
      const patch = now.flat ? {} : pins(this.data)
      if (JSON.stringify(now) !== JSON.stringify(this.data.dice.map)) patch['dice.map'] = now
      if (patch.fmNodes || patch['dice.map']) this.setData(patch)
    },
    _mapPin(e) { if (!this.data.dice.map) return; this._mapPick = e.detail.nodeId != null ? e.detail.nodeId : e.currentTarget.dataset.id; this._mapPinAt = Date.now(); this.onDiceFeel({ detail: { name: 'tap' } }); this._diceMapSync() },
    /** 点空白。有的机器点站也会跟着报一次空白，刚点过站的不算 */
    _mapBlank() { if (this._mapPick == null || Date.now() - (this._mapPinAt || 0) < 300) return; this._mapPick = null; this._diceMapSync() },
  }
  return api
}
module.exports = { methods, lines, card, within }
