'use strict'
/**
 * xfer-20261207 FLOW 车道:原型 walk.js / map.js chapterLeg / core.js showBrief 的「行为」移植到故事流。
 *
 *   1. 边走边听(原型 openWalk):安静的一屏 —— 章节牌、本章真实进度、下一站名字与步行分钟、
 *      箭头指向下一站、到站时轻震两下;44px 以上带字的大按钮。只读页面已有的定位(this._loc),
 *      不另开 GPS;朝向只在这一屏开着时听(减少动态效果时不听,箭头按正北朝上)。
 *      业主规则:没有提示音(原型 chime / dirPing 全部去掉),旁白是内容 —— 作者配了整章旁白才给开关。
 *   2. 罗盘:针指向下一站(没开朝向 = 正北朝上),50 米内显示「到了」。
 *   3. 地图只看这一段(原型 chapterLeg):本章走过的站打勾,下一站高亮,线只画「上一站 → 下一站」。
 *      玩家看见的章间骑行(贴着路开、倒数米数分钟、再出卡)由 openChapterFull 在正文露出来之前
 *      调 _beginChapterLeg;这里只给出这一段的起止与米数 / 分钟。
 *      「导航去这里」仍交给微信地图(wx.openLocation,节点坐标本来就是 GCJ-02,原样传)。
 *   4. 出发前(原型 showBrief):开场页多一行路线读数和「第一站」卡。
 *
 * 写成 { data, methods } 混入,页面只留几行钩子(index.js / index.wxml),免得和其它车道撞文件。
 */
const { ARRIVAL_RADIUS_METERS } = require('./arrival-radius.js')
const { bearing, meters } = require('./play-topbar.js')
const { buildPlayRoute } = require('../../../utils/play-ui-contract.js')
// 慢放钩子 getApp().globalData.motionScale(MOTION-POP 车道;线上恒为 1)
const msc = () => { let s = 1; try { s = Number(getApp().globalData.motionScale) } catch (e) {} return s > 0 && s <= 50 ? s : 1 }

const WALK_M_PER_MIN = 80          // 与地点卡(play-stage-pops.js)同一口径
const NEAR_METERS = 150            // 「快到了」轻震一下
const HEADING_STEP = 4
const PILL_TUCK_PX = 24            // 往下读 24px 收成圆钮,往回 24px 放开(原型 walkpill .min)
const PILL_ENTER_MS = 3200         // 章节打开 3.2 秒后胶囊才从屏底滑上来(原型 walk.js:115 setTimeout(… 'on', 3200))
const WALK_START_GAP = 160        // 原型 walk.js:开始这一站后卡顶离屏顶 160px
const WALK_OUT_MS = 450           // 原型 walk.js closeWalk:.walk.out 淡出 .45s,setTimeout(remove, 450)

const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : null }
const hasXY = (n) => !!n && num(n.lat) !== null && num(n.lng) !== null && !(Number(n.lat) === 0 && Number(n.lng) === 0)
const sameId = (a, b) => a != null && b != null && String(a) === String(b)
const locPoint = (loc) => (loc && num(loc.latitude) !== null && num(loc.longitude) !== null ? { lat: Number(loc.latitude), lng: Number(loc.longitude) } : null)

function distanceText(m) {
  if (m == null) return ''
  return m >= 1000 ? (m / 1000).toFixed(1) + ' 公里' : Math.round(m) + ' 米'
}
function walkMinutes(m) { return m == null ? null : Math.max(1, Math.ceil(m / WALK_M_PER_MIN)) }

/** 本章带坐标的站(故事玩法不在地图上,不算「要走的站」);章节 id 缺失时用全部。 */
function chapterStops(nodes, chapterId) {
  const list = (nodes || []).filter(hasXY)
  if (chapterId == null || chapterId === '') return list
  const own = list.filter((n) => sameId(n.chapterId, chapterId))
  return own.length ? own : list
}

/** 针的角度(相对屏幕上方):方位角减朝向。没有位置或没有坐标 → null。 */
function needleAngle(player, target, heading) {
  if (!player || !hasXY(target)) return null
  return Math.round(((bearing(player, { lat: Number(target.lat), lng: Number(target.lng) }) - (heading || 0)) % 360 + 360) % 360)
}

/** 罗盘读数:far = 还在路上(给距离);here = 50 米内(「到了」);'' = 没有下一站或没有坐标。 */
function compassView(loc, nextNode, heading) {
  const me = locPoint(loc)
  if (!hasXY(nextNode)) return { needle: null, state: '', text: '' }
  if (!me) return { needle: null, state: 'far', text: '' }
  const m = meters(me, { lat: Number(nextNode.lat), lng: Number(nextNode.lng) })
  const here = m <= ARRIVAL_RADIUS_METERS
  return { needle: needleAngle(me, nextNode, heading), state: here ? 'here' : 'far', text: here ? '到了' : distanceText(m) }
}

/** 边走边听这一屏的全部读数。 */
function walkView(input) {
  const o = input || {}
  const chapter = o.chapter || {}
  const stops = chapterStops(o.nodes, chapter.id)
  const done = stops.filter((n) => n.done).length
  const total = stops.length
  const next = hasXY(o.nextNode) ? o.nextNode : null
  const me = locPoint(o.loc)
  const m = next && me ? meters(me, { lat: Number(next.lat), lng: Number(next.lng) }) : null
  const here = m != null && m <= ARRIVAL_RADIUS_METERS
  const min = walkMinutes(m)
  const route = (o.nodes || []).filter((x) => x && x.nodeId != null)
  const located = route.some(hasXY) ? route.filter(hasXY) : route
  const num = next ? located.findIndex((x) => sameId(x.nodeId, next.nodeId)) + 1 : 0   // 原型到站卡「到了 · 第 N 站」= 全线第几站(同 doneStopCard)
  return {
    plate: { k: chapter.idxLabel || '', t: chapter.name || '' },
    progress: { done, total, pct: total ? Math.round(done / total * 1000) / 1000 : 0, text: total ? '本章 ' + done + ' / ' + total + ' 站' : '' },
    next: next ? {
      nodeId: next.nodeId, num, name: next.name || '下一站', address: next.address || '',
      meters: m == null ? null : Math.round(m), distText: here ? '到了' : distanceText(m),
      minText: here ? '就在这里' : (min ? '步行约 ' + min + ' 分钟' : ''),
      arrived: here, needle: needleAngle(me, next, o.heading),
    } : null,
    state: !next ? 'done' : (here ? 'here' : (me ? 'walking' : 'noloc')),
  }
}

/**
 * 只看这一段:本章走过的站(打勾)+ 下一站(高亮),线只连「上一站 → 下一站」。
 * fmNodes 是页面已经算好的地图点(编号 / 状态 / 图),这里只挑、不改口径。
 */
/** 章间骑行挂上的页面。正文已经在屏上时 _maybeLeg 不再补播。 */
let rideHost = null
function attachRide(page) { rideHost = page || null }
function notifyRide() {
  if (rideHost && typeof rideHost._maybeLeg === 'function') {
    try { rideHost._maybeLeg(true) } catch (e) { /* 骑行层没接上时,章列照常 */ }
  }
}

function legView(input) {
  const o = input || {}
  const next = hasXY(o.nextNode) ? o.nextNode : null
  if (!next) return { on: false, nodes: [], polyline: [], prevName: '', meters: null, minutes: null, fromId: null, toId: null }
  const nodes = o.nodes || []
  const fm = o.fmNodes || []
  const chapterId = (o.chapter || {}).id
  const visited = chapterStops(nodes, chapterId).filter((n) => n.done && !sameId(n.nodeId, next.nodeId))
  const doneOrdered = (list) => list.slice().sort((a, b) => (Number(a.doneAt) || 0) - (Number(b.doneAt) || 0))
  const prev = doneOrdered(visited).pop() || doneOrdered(nodes.filter((n) => hasXY(n) && n.done)).pop() || null
  const pick = (n, state) => {
    const f = fm.find((x) => sameId(x.nodeId, n.nodeId))
    return Object.assign({ nodeId: n.nodeId, num: '', lat: n.lat, lng: n.lng, imgUrl: '' }, f || {}, { state })
  }
  const legNodes = visited.map((n) => pick(n, 'completed'))
  if (prev && !visited.some((n) => sameId(n.nodeId, prev.nodeId))) legNodes.push(pick(prev, 'completed'))
  legNodes.push(pick(next, 'target'))
  const walked = prev ? Math.round(meters({ lat: Number(prev.lat), lng: Number(prev.lng) }, { lat: Number(next.lat), lng: Number(next.lng) })) : null
  return {
    on: true, nodes: legNodes, polyline: prev ? buildPlayRoute([prev, next], 'classic') : [], prevName: prev ? (prev.name || '') : '',
    meters: walked, minutes: walkMinutes(walked), fromId: prev ? prev.nodeId : null, toId: next.nodeId,
  }
}

/** 阅读面章首(原型 openChapter chapterRoute):本章带坐标的站,编号按整条路线,当前站高亮。
 *  分钟:有路线公里数 km 时按原型 core.js:117-118 —— 每站 st.min = max(2, round(km·1000 / 站数 / 70)) + (i·7 % 3)(i = 整条路线里的序号),
 *  本章 = 本章各站 st.min 之和(每站的 min 就是从上一站走过来,含上一章末站 → 本章第一站);没有 km 时退回站间直线 80 米/分钟。 */
function readingRoute(nodes, chapterId, km) {
  // proto-1208(lead r2:「本章要走 N 站」没出来):原型 chapterRoute 列的是本章所有站;站点没带坐标时不再整块不出,编号按整条路线的顺序
  const located = (nodes || []).some(hasXY)
  const all = located ? (nodes || []).filter(hasXY) : (nodes || []).filter((n) => n && n.nodeId != null)
  let stops = chapterStops(nodes, chapterId)
  if (located && chapterId != null && chapterId !== '' && !stops.some((n) => sameId(n.chapterId, chapterId))) stops = []   // 业主 12-14:本章没有站(过去之灵)就不列整条路线
  if (!stops.length && !located) { const own = all.filter((n) => chapterId != null && chapterId !== '' && sameId(n.chapterId, chapterId)); stops = own.length ? own : all }
  if (!stops.length) { notifyRide(); return { minutes: 0, count: 0, stops: [] } }
  let walked = 0
  // proto/read-r7 原型 chapterRoute 把本章每站的 st.min 相加,第一站的那一段从上一站(上一章末站)走过来也算在内
  const at = located ? all.findIndex((x) => sameId(x.nodeId, stops[0].nodeId)) : -1
  if (at > 0) walked += meters(all[at - 1], stops[0])
  for (let i = 1; i < stops.length; i++) walked += meters(stops[i - 1], stops[i])
  const N = (nodes || []).filter((n) => n && n.nodeId != null).length
  const leg = km > 0 && N ? Math.max(2, Math.round(km * 1000 / N / 70)) : 0
  const ord = (n) => (nodes || []).filter((x) => x && x.nodeId != null).findIndex((x) => sameId(x.nodeId, n.nodeId))
  const minutes = leg ? stops.reduce((a, n) => a + leg + ((Math.max(0, ord(n)) * 7) % 3), 0) : walked > 0 ? walkMinutes(walked) : Math.max(2, stops.length * 2)
  const next = stops.find((n) => !n.done)
  notifyRide()
  return {
    minutes,
    count: stops.length,   // WXML 里 stops.length 在真机渲染层取不到(DevTools 实测为空),条件与「N 站」都读 count
    stops: stops.map((n) => {
      const i = all.findIndex((x) => sameId(x.nodeId, n.nodeId))
      return { id: n.nodeId, n: i >= 0 ? i + 1 : 0, name: String(n.name || '').replace(/^\s*\d+\s*[·.、]\s*/, ''), done: !!n.done, now: !!(next && sameId(next.nodeId, n.nodeId)) }
    }),
  }
}

/** proto/flow-1210 原型 games.js playStop:内嵌(present=inline)的站从正文里点开时,玩法就长在卡下面,正文不换屏。
 *  只认「正文开着 + 这一站有会话玩法 + 作者配的是内嵌」;其余(整屏 / 老任务页 / 到达类)照旧。 */
function opensInPlace(node, present, chapterFull) {
  return !!node && !!chapterFull && !!node.hasAdvanced && present === 'inline'
}

/** proto/flow-1210:同一章重铺(开玩 / 玩完 / 会话回包)时认出「上一份里已经显形过」的段落,不让整篇字重新淡入一遍。
 *  键 = 种类 + 站 + 正文开头;新露出来的段落不在上一份里,照常显形(原型 S.resolve:只有下一组是新出现的)。 */
function paraKey(p) {
  return [p.kind || 'text', p.nodeId == null ? '' : p.nodeId, String(p.text || p.url || '').slice(0, 40)].join('|')
}
function seenParas(prev) {
  const keys = {}
  ;(Array.isArray(prev) ? prev : []).forEach((p) => { if (p && p.in) keys[paraKey(p)] = true })
  return (item) => !!item && keys[paraKey(item)] === true
}

/** proto/flow-1210 原型 stop.js paintCard(st.done):完成的站在正文里留一张卡 ——「第 N 站 · 已完成」+ ✓ + 这一站的结果。
 *  结果只用服务端在完成之后才下发的那句(node.reveal,_answerTextForSetData 把关);没有就写「已完成」,跳过的站写「已跳过」。
 *  编号按整条路线(与章首路线清单同一口径)。 */
const clip60 = (t) => (t.length > 60 ? t.slice(0, 60) + '…' : t)
/** STORY-FLOW 1211:mine = 本机提交时记下的玩家自己的答案 { t: 文字 / 选项, img: 照片缩略 };没有记录(换了设备)只写揭晓的答案。
 *  mine 与答案相同时只写一行答案;不同时「你的答案 …」+「答案 …」(原型完成卡)。 */
function doneStopCard(n, nodes, mood, mine) {
  const list = (nodes || []).filter((x) => x && x.nodeId != null)
  const located = list.some(hasXY) ? list.filter(hasXY) : list
  const at = located.findIndex((x) => sameId(x.nodeId, n.nodeId))
  const skipped = !!n.skipped || String(n.completionMode || '').toUpperCase() === 'SKIPPED'
  const answer = String(n.reveal || '').replace(/\s+/g, ' ').trim()
  const own = String((mine && mine.t) || '').replace(/\s+/g, ' ').trim()
  const img = !skipped && mine && typeof mine.img === 'string' && /^(https?:|wxfile:|\/)/.test(mine.img) ? mine.img : ''
  const same = !!own && own.toLowerCase() === answer.toLowerCase()
  return {
    kind: 'stopdone', nodeId: n.nodeId, mood: mood || '',
    k: (at >= 0 ? '第 ' + (at + 1) + ' 站 · ' : '') + '已完成',
    name: String(n.name || '').replace(/^\s*\d+\s*[·.、]\s*/, ''),
    result: skipped ? '已跳过' : clip60(answer) || '已完成',
    mine: skipped || same ? '' : clip60(own), mineImg: img, ans: !skipped && (own && !same || img) ? clip60(answer) : '', same: !skipped && same,
  }
}

/** proto/flow-1210:原型玩完一站正文下滚 240px(390 宽);按屏宽折算,取整 */
function flowStep(width) {
  const w = Number(width)
  return Math.round(240 * (w > 0 ? w : 390) / 390)
}

/** proto/read-r7b:路线清单挂到第一段的下一项上(routeBefore),在那一项的循环体里排第一个,屏上仍紧跟第一段 */
function placeRoute(paras, route) {
  const k = paras.findIndex((p) => p.routeAfter)
  if (k >= 0 && paras[k + 1] && route && route.count) Object.assign(paras[k + 1], { routeBefore: true, route })   // 业主 12-14:本章没有站就不出「本章要走 0 站」
  return paras
}

/** 原型 openChapter:章节图不放在章名下。两段正文之后插入;两段不够、先遇到站点卡,就插在站点卡前。 */
function placeChapterCover(items, cover) {
  let texts = 0
  let at = items.length
  for (let i = 0; i < items.length; i++) {
    const k = items[i] && items[i].kind
    if (k === 'game' || k === 'kit' || k === 'journeyCheck') { at = i; break }
    // 原型 openChapter:一个文字块的各行都铺完才看要不要插图,所以图落在「累计够两行的那个块」的末尾,不拆开一个块
    if (k === 'text') { texts += 1; if (texts >= 2) { at = i + 1; while (at < items.length && items[at] && items[at].kind === 'text' && items[at].blk != null && items[at].blk === items[i].blk) at += 1; break } }
  }
  if (texts < 2 && at === items.length) at = Math.min(texts, items.length)
  items.splice(at, 0, cover)
  return items
}

/** 出发前:路线读数(站数 / 公里 / 分钟,有才出)+ 第一站。 */
function briefView(input) {
  const o = input || {}
  const places = (o.nodes || []).filter(hasXY)
  const first = places.find((n) => !n.done) || null
  const stats = []
  if (places.length) stats.push({ v: String(places.length), k: '站' })
  const km = num(o.km)
  if (km && km > 0) stats.push({ v: String(Math.round(km * 10) / 10), k: '公里' })
  const mins = num(o.minutes)
  if (mins && mins > 0) stats.push({ v: String(Math.round(mins)), k: '分钟' })
  return { stats, first: first ? { name: first.name || '', address: first.address || '' } : null }
}

/** 「开始这一站」滚动目标:卡顶落在滚动区顶下 160px(原型 390 宽稿,按屏宽等比)。 */
function walkStartTop(box, card) {
  const w = Number(box && box.width) || 390
  const top = (Number(box.scrollTop) || 0) + (Number(card.top) || 0) - (Number(box.top) || 0) - Math.round(WALK_START_GAP * w / 390)
  return Math.max(0, top)
}

/** 往下读收起、往回或到底放开(原型 walkpill 的 Safari 工具条式行为)。返回新的 min 值或 null(不变)。 */
function pillTuck(state, scrollTop, scrollHeight, viewHeight) {
  const s = state || { last: 0, acc: 0, min: false }
  const y = Number(scrollTop) || 0
  const d = y - s.last
  s.last = y
  s.acc = Math.sign(d) === Math.sign(s.acc) ? s.acc + d : d
  const end = scrollHeight && viewHeight ? y + viewHeight >= scrollHeight - 40 : false
  let min = s.min
  if (end || y < 40 || s.acc < -PILL_TUCK_PX) min = false
  else if (s.acc > PILL_TUCK_PX) min = true
  if (min === s.min) return null
  s.min = min
  return min
}

const data = {
  flowHold: 0,   // proto/flow-1210:玩完到重铺之间,玩法块保持的最小高度(px);0 = 不撑
  walk: { show: false, out: false, view: null, voice: false, voiceOn: false },
  walkPill: { min: false, on: 0, ms: '', held: '', voice: '' },   // 2026-12-14 业主:held 手上那段旁白的 key(在念 / 暂停着),胶囊变播放器;voice 本章带配音的段的 key(换行隔开),有才出胶囊、水位按它算
  flowCompass: { needle: null, state: '', text: '' },
  storyLeg: { on: false, all: false, nodes: [], polyline: [], prevName: '' },
  flowBrief: { stats: [], first: null },
  chapterRoute: { minutes: 0, count: 0, stops: [] },
}

function methods() {
  const api = {
    /** rebuild 之后调一次:罗盘针、地图这一段、开场读数、开着的边走边听。 */
    _flowSync() {
      const d = this.data
      const leg = legView({ nodes: d.nodes, fmNodes: d.fmNodes, nextNode: d.nextNode, chapter: d.chapter })
      const patch = {
        flowCompass: compassView(this._loc, d.nextNode, this._flowHeading || 0),
        storyLeg: Object.assign({}, leg, { all: !!(d.storyLeg && d.storyLeg.all) }),
      }
      if (d.chapterFull && d.lookOn && d.chapter && !d.chapter.ending) {
        patch.chapterRoute = readingRoute(d.nodes, d.chapter.id, this._routeKm && this._routeKm())
        const k = (d.chapterParas || []).findIndex((p) => p && p.routeBefore)   // proto/read-r7b:第一段那一项上的 route 一起刷新
        if (k >= 0) patch['chapterParas[' + k + '].route'] = patch.chapterRoute
      }
      if (d.storyIntro && d.storyIntro.show) {
        const cards = d.chapterCards || []
        const sum = (f) => cards.reduce((a, c) => a + (parseFloat(f(c)) || 0), 0)
        patch.flowBrief = briefView({ nodes: d.nodes, km: sum((c) => c.mileage), minutes: sum((c) => c.timeText) })
      }
      this.setData(patch)
      if (d.walk && d.walk.show) this._walkPaint()
      if (typeof this._maybeLeg === 'function') this._maybeLeg()
    },
    /** 页面已有的定位回调里调(不新开定位)。只在读数变了才 setData。 */
    _onFlowLocation() {
      const next = compassView(this._loc, this.data.nextNode, this._flowHeading || 0)
      const cur = this.data.flowCompass || {}
      if (next.text !== cur.text || next.state !== cur.state || next.needle !== cur.needle) this.setData({ flowCompass: next })
      if (this.data.walk && this.data.walk.show) this._walkPaint()
    },
    _walkPaint() {
      const d = this.data
      if (!this._flowHeadingCb) this._startFlowHeading()   // 切后台回来接着听朝向
      const view = walkView({ chapter: d.chapter, nodes: d.nodes, nextNode: d.nextNode, loc: this._loc, heading: this._flowHeading || 0 })
      this._walkPing(view)
      const sn = this._storyNarration, held = sn && sn.held()   // 2026-12-14 业主:章节配音(后台播放器)在念 / 暂停着也出旁白钮,开关跟悬浮窗上的真实状态
      this.setData({ 'walk.view': view, 'walk.voice': !!held || !!(d.chapter && d.chapter.audioUrl), 'walk.voiceOn': held ? !!sn.playing() : d.audioNodeId === 'chapter' && !!d.audioPlaying })
    },
    /** 到站震两下,快到了(150 米)轻震一下;每站各一次。没有声音(业主规则)。 */
    _walkPing(view) {
      const n = view && view.next
      if (!n || n.meters == null || typeof wx === 'undefined' || typeof wx.vibrateShort !== 'function') return
      const key = String(n.nodeId)
      this._walkPinged = this._walkPinged || {}
      const was = this._walkPinged[key] || ''
      if (n.arrived && was !== 'here') {
        this._walkPinged[key] = 'here'
        // 原型 walk.js:101 到站 vibrate([30, 60, 30]):两下中等(30ms 落在 medium 档),间隔 30+60=90ms
        wx.vibrateShort({ type: 'medium' })
        this._walkTimers = (this._walkTimers || []).concat(setTimeout(() => { try { wx.vibrateShort({ type: 'medium' }) } catch (e) {} }, 90))
      } else if (!n.arrived && n.meters <= NEAR_METERS && !was) {
        this._walkPinged[key] = 'near'
        wx.vibrateShort({ type: 'light' })
      }
    },
    openWalk() {
      if (!this.data.chapterFull || (this.data.walk && this.data.walk.show)) return
      this.setData({ 'walk.show': true, 'walk.out': false, sessionToolsOpen: false })
      this._walkPaint()
      this._startFlowHeading()
      // 边走边听:作者配了整章旁白就接着放(内容,不是提示音);已经在放就不动
      if (this.data.chapter && this.data.chapter.audioUrl && !(this.data.audioNodeId === 'chapter' && this.data.audioPlaying) && typeof this.playChapterAudio === 'function') this.playChapterAudio()
    },
    closeWalk() {
      if (!this.data.walk || !this.data.walk.show) return
      this._stopFlowHeading()
      const hide = () => this.setData({ 'walk.show': false, 'walk.out': false })
      if (this.data.reducedMotion) { hide(); return }
      this.setData({ 'walk.out': true })
      this._walkTimers = (this._walkTimers || []).concat(setTimeout(hide, WALK_OUT_MS * msc()))   // 原型 .walk.out 淡出 .45s,450ms 后才移走
    },
    onWalkNav() { if (typeof this.openNextStopNav === 'function') this.openNextStopNav() },
    /** 「开始这一站 / 我已到达」:回到故事流里这一站的卡(到达仍由那张卡和服务端裁决,这里不替它到达)。 */
    onWalkStart() {
      const view = this.data.walk && this.data.walk.view
      const id = view && view.next && view.next.nodeId
      this.closeWalk()
      if (id == null) return
      // 原型 walk.js「开始这一站」:滚到这一站的卡离顶 160px(390 宽稿),不贴顶——贴顶会落在 .chfull__cap 不透明顶带下面
      const anchor = () => this.setData({ chapterGameAnchor: '' }, () => this.setData({ chapterGameAnchor: 'chapter-game-' + id }))
      if (typeof this.createSelectorQuery !== 'function') { anchor(); return }
      const q = this.createSelectorQuery()
      q.select('#chapter-game-' + id).boundingClientRect()
      q.select('.chfull__scroll').fields({ node: true, size: true, scrollOffset: true, rect: true })
      q.exec((res) => {
        const card = res && res[0]
        const box = res && res[1]
        if (!card || !box || !box.node || typeof box.node.scrollTo !== 'function') { anchor(); return }
        box.node.scrollTo({ top: walkStartTop(box, card), animated: !this.data.reducedMotion })
      })
    },
    /** proto/flow-1210 原型 stop.js:30:点完成的站卡 = 轻提示「站名 · 结果」 */
    onDoneStopTap(e) {
      const id = e && e.currentTarget && e.currentTarget.dataset.nodeid
      const card = (this.data.chapterParas || []).concat(...(this.data.chapterPrior || []).map((c) => c.items || [])).find((p) => p.kind === 'stopdone' && sameId(p.nodeId, id))   // STORY-FLOW 1211:前几章的完成卡同样只出提示
      if (card && typeof this.diegetic === 'function') this.diegetic(card.name + ' · ' + (card.mine ? '你的答案 ' + card.mine + ' · 答案 ' + (card.ans || card.result) : card.result))
    },
    /** proto/flow-1210:「继续」之前量一次内嵌玩法块此刻的高度(判定收起之后的样子),写成它的最小高度,再往下走。
     *  「继续」会先清掉玩法数据、等到站 / 提交回包才重铺整章;这段时间块不塌,滚动位置不被顶回去。重铺时归零(openChapterFull)。
     *  正文没开 / 不是内嵌 / 量不到:直接往下走。量的这一下里再点一次不重复继续。 */
    _flowHoldKit(next) {
      if (this._flowHolding) return
      const kit = this.data.playKit && this.data.playKit.kit
      if (!this.data.chapterFull || !kit || kit.present !== 'inline' || typeof this.createSelectorQuery !== 'function') { next(); return }
      this._flowHolding = true
      this.createSelectorQuery().select('.chfull__kit').boundingClientRect().exec((res) => {
        this._flowHolding = false
        const h = res && res[0] ? Math.round(res[0].height) : 0
        if (h > 0) this.setData({ flowHold: h }, next); else next()
      })
    },
    /** proto/flow-1210 原型 core.js:316-321 S.resolve:这一站刚完成 → 下一组露出来,正文平滑往下带 240px(原型 390 宽下的值,按屏宽折算)。
     *  用「本章已完成的站数比上一次重铺多了」认这一下:同一次完成重铺两遍也只滚一次;新开一章 / 只读回看只记数不滚。减弱动效时不带动画。 */
    _flowAfterDone(skip) {
      const chapter = this.data.chapter || {}
      const n = (this.data.nodes || []).filter((x) => x && x.done && sameId(x.chapterId, chapter.id)).length
      const prev = this._flowDone
      this._flowDone = { id: String(chapter.id), n }
      if (skip || !prev || prev.id !== String(chapter.id) || n <= prev.n) return
      this.createSelectorQuery().select('.chfull__scroll').fields({ node: true, size: true, scrollOffset: true }).exec((res) => {
        const box = res && res[0]
        if (!box || !this.data.chapterFull || !box.node || typeof box.node.scrollTo !== 'function') return
        box.node.scrollTo({ top: box.scrollTop + flowStep(box.width), animated: !this.data.reducedMotion })
      })
    },
    /** 章节配音这一拍念哪些段,返回 [段, 念过的也再念]。平时 = 视口里带配音的段;刚点了「边走边听」= 从屏上这一段到本章末,
     *  屏上和后面都没有带配音的段就从本章头念。lines = chapterParas,list = 各段的位置,box = 滚动区。 */
    _narrPick(lines, list, box) {
      const again = this._narrAgain > Date.now()
      this._narrAgain = 0
      let pick = lines.filter((ln, i) => ln.narrationVoice && list[i] && list[i].bottom > box.top + 80 && (again || list[i].top < box.bottom - 40))
      if (again && !pick.length) pick = lines.filter((ln) => ln.narrationVoice)
      return [pick.map((ln) => ({ key: ln.voiceKey, url: ln.narrationVoice })), again]
    },
    /** 2026-12-14 业主「边走边听 = 后台念 + 正文里能暂停、继续,没有另一页」:旁白在手上 → 暂停 ⇄ 继续;不在手上 → 从屏上这一段念到本章末(念过的也再念)。 */
    onWalkVoice() { const sn = this._storyNarration; if (sn && sn.held()) { if (sn.playing()) sn.pause(); else sn.resume() } else { this._narrAt = 0; this._narrAgain = Date.now() + 1500; this.measureChapter() } },
    _flowScroll(e) {
      const d = this.data
      if (!d.chapterFull || !d.walkPill.voice) return   // 胶囊不在屏上就不写
      const det = (e && e.detail) || {}
      this._pillState = this._pillState || { last: 0, acc: 0, min: false }
      if (!this._flowViewH) { try { this._flowViewH = (wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()).windowHeight || 0 } catch (err) { this._flowViewH = 0 } }
      const min = pillTuck(this._pillState, det.scrollTop, det.scrollHeight, this._flowViewH)
      if (min !== null) this.setData({ 'walkPill.min': min })
    },
    toggleStoryLeg() { this.setData({ 'storyLeg.all': !(this.data.storyLeg && this.data.storyLeg.all) }) },
    // 朝向:只在边走边听开着时听;减少动态效果时不听(箭头正北朝上)。顶栏雷达自己那一路不受影响。
    _startFlowHeading() {
      if (this._flowHeadingCb || this.data.reducedMotion || typeof wx === 'undefined' || typeof wx.onCompassChange !== 'function') return
      this._flowHeadingCb = (res) => {
        const dir = Math.round((res && res.direction) || 0)
        const delta = Math.abs(((dir - (this._flowHeading || 0) + 540) % 360) - 180)
        if (delta < HEADING_STEP) return
        this._flowHeading = dir
        if (this.data.walk && this.data.walk.show) this._walkPaint()
      }
      wx.onCompassChange(this._flowHeadingCb)
      try { wx.startCompass({ fail: () => {} }) } catch (e) {}
    },
    _stopFlowHeading() {
      if (!this._flowHeadingCb) return
      try { wx.offCompassChange && wx.offCompassChange(this._flowHeadingCb) } catch (e) {}
      this._flowHeadingCb = null
      this._flowHeading = 0
      if (!this._headingCb) { try { wx.stopCompass({ fail: () => {} }) } catch (e) {} }   // 顶栏雷达还在听就别关
    },
    /** 每打开一章:胶囊先藏在屏底下,3.2 秒后滑上来(原型 .walkpill → .on)。同一章重铺不再藏一次。 */
    _walkPillArm(fresh) {
      const voice = (this.data.chapterParas || []).filter((p) => p && p.narrationVoice).map((p) => p.voiceKey).join('\n')   // 每次重铺都看:本章有配音才出胶囊
      if (voice !== this.data.walkPill.voice) this.setData({ 'walkPill.voice': voice })
      if (!fresh) return
      clearTimeout(this._walkPillT)
      this._walkPillPending = !!(this.data.chapterGate && this.data.chapterGate.show)   // 章节门还在:门收起时再数(原型 openChapter 在门之后)
      this._pillState = null
      const k = msc()
      this.setData({ 'walkPill.on': 0, 'walkPill.min': false, 'walkPill.ms': k === 1 ? '' : '--ms:' + k + ';' })
      if (this._walkPillPending) return
      this._walkPillT = setTimeout(() => {
        this._walkPillT = 0
        if (!this._playDisposed && this.data.chapterFull) this.setData({ 'walkPill.on': 1 })
      }, PILL_ENTER_MS * k)
    },
    _stopFlow() {
      if (this._walkPillT) clearTimeout(this._walkPillT)
      this._walkPillT = 0
      this._stopFlowHeading();
      (this._walkTimers || []).forEach((t) => clearTimeout(t))
      this._walkTimers = []
      // 正在淡出的边走边听(看全文后 240ms 内切后台):收起的那一拍已被清掉,这里直接收,别留一层透明全屏挡住故事流
      if (this.data.walk && this.data.walk.show && this.data.walk.out) this.setData({ 'walk.show': false, 'walk.out': false })
    },
    /** 回前台(onShow):_stopFlow 清掉的东西接回来。胶囊还没滑上来(3.2 秒内切了后台)就重数一次;边走边听开着就按现在的位置重画、续上朝向。 */
    _resumeFlow() {
      if (!this.data.chapterFull) return
      const pill = this.data.walkPill || {}
      if (!pill.on && !this._walkPillT && !this._walkPillPending) this._walkPillArm(true)
      if (this.data.walk && this.data.walk.show && !this.data.walk.out) { this._walkPaint(); this._startFlowHeading() }
    },
  }
  return api
}

module.exports = {
  data, methods, walkView, walkStartTop, compassView, legView, briefView, pillTuck, chapterStops, needleAngle, walkMinutes,
  readingRoute, placeRoute, placeChapterCover, flowStep, doneStopCard, opensInPlace, seenParas, attachRide, WALK_M_PER_MIN, NEAR_METERS,
}
