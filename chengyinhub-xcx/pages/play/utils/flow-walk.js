'use strict'
/**
 * xfer-20261207 FLOW 车道:原型 walk.js / map.js chapterLeg / core.js showBrief 的「行为」移植到故事流。
 *
 *   1. 边走边听 = 胶囊 / 播放器(cy-walk-player):后台念本章配音,正文里暂停、继续。
 *      2026-12-14 业主「没有新的一页」:原来那一屏(openWalk / closeWalk / 朝向 / 到站轻震)已不可达,代码删除。
 *   2. 罗盘:针指向下一站(正北朝上),50 米内显示「到了」。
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
const PF = require('./perf-flags.js')   // hud 构建期开关
// 慢放钩子 getApp().globalData.motionScale(MOTION-POP 车道;线上恒为 1)
const msc = () => { let s = 1; try { s = Number(getApp().globalData.motionScale) } catch (e) {} return s > 0 && s <= 50 ? s : 1 }

const WALK_M_PER_MIN = 80          // 与地点卡(play-stage-pops.js)同一口径
const PILL_TUCK_PX = 24            // 往下读 24px 收成圆钮,往回 24px 放开(原型 walkpill .min)
const PILL_ENTER_MS = 3200         // 章节打开 3.2 秒后胶囊才从屏底滑上来(原型 walk.js:115 setTimeout(… 'on', 3200))

const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : null }
const hasXY = (n) => !!n && num(n.lat) !== null && num(n.lng) !== null && !(Number(n.lat) === 0 && Number(n.lng) === 0)
const sameId = (a, b) => a != null && b != null && String(a) === String(b)
// 票夹开场片 opening-v2 接着的首章混音(onLoad 就从 10.1 秒起播,/nodes 回来后同一个文件接着念,不换源重播)
const LEAD_URL = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/xfer-20261207/xmas/narr-1213/xmas-narr-1-91bcda-s1-80k.m4a'
const leadHeld = (p) => !!p._storyNarration && /\|carol-lead$/.test(p._storyNarration.held())
const locPoint = (loc) => (loc && num(loc.latitude) !== null && num(loc.longitude) !== null ? { lat: Number(loc.latitude), lng: Number(loc.longitude) } : null)

/** 站名去掉路线序号「1 · 外滩源」→「外滩源」(play-fly / run-start-mode 共用,r17 L06 收口) */
const stripNo = (s) => String(s || '').replace(/^\s*\d+\s*[·.、]\s*/, '')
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

/**
 * 只看这一段:本章走过的站(打勾)+ 下一站(高亮),线只连「上一站 → 下一站」。
 * fmNodes 是页面已经算好的地图点(编号 / 状态 / 图),这里只挑、不改口径。
 */
/** 章间骑行挂上的页面。正文已经在屏上时 _maybeLeg 不再补播。 */
let rideHost = null
function attachRide(page) { rideHost = page || null }
/** routes16 perf 第六轮:页面卸载时放掉(原来一直挂到下一个游玩页,整页数据跟着留在内存里) */
function detachRide(page) { if (rideHost === page) rideHost = null }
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
      return { id: n.nodeId, n: n.placeNum != null ? (Number(n.placeNum) || '') : i >= 0 ? i + 1 : 0, name: stripNo(n.name), done: !!n.done, now: !!(next && sameId(next.nodeId, n.nodeId)) }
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
  const noPhoto = !skipped && !!(mine && mine.noPhoto) && !img   // 真机 z45 Q98a:「不拍照，继续」过的拍照站,作者的揭示多在说那张照片
  return {
    kind: 'stopdone', nodeId: n.nodeId, mood: mood || '',
    k: (n.placeNum != null ? (Number(n.placeNum) > 0 ? '第 ' + Number(n.placeNum) + ' 站 · ' : '') : at >= 0 ? '第 ' + (at + 1) + ' 站 · ' : '') + '已完成',   // 1.06z 复查:与到站半屏、章首清单同一个站号
    name: stripNo(n.name),
    result: skipped ? '已跳过' : noPhoto ? '没拍照，照样算过' : clip60(answer) || '已完成',
    echo: !skipped && mine && mine.echo ? Object.assign({ station: stripNo(n.name), kind: img ? 'image' : 'text', img, answer: clip60(own) }, mine.echo) : null,
    mine: skipped || same || noPhoto ? '' : clip60(own), mineImg: img, ans: !skipped && !noPhoto && (own && !same || img) ? clip60(answer) : '', same: !skipped && !noPhoto && same,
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

/* c1-IMPROVE-4「剩余路程」:算法在 pages/playkit/utils/remaining-route.js(异步分包,不占 pages/play)。
 * 首次 _flowSync 时取模块;取回前沿用当前值,取回后立刻按当前站点补算一次。剩余路程只在菜单里显示,菜单开时模块早已就绪。 */
let remainMod = null, remainLoading = false
function remainOf(page) {
  const d = page.data
  if (remainMod) return remainMod.remainingText(d.nodes, (page._topicMeta || {}).totalTime)
  if (!remainLoading && typeof require.async === 'function') {
    remainLoading = true
    try {
      require.async('../../playkit/utils/remaining-route.js').then((m) => {
        remainMod = m
        try { if (page.data && !page.data.carol) page.setData({ remainText: remainOf(page) }) } catch (e) {}
      }, () => { remainLoading = false })
    } catch (e) { remainLoading = false }
  }
  return d.remainText || ''
}
/** c1-IMPROVE-2:首次开局的三步说明,每台手机只看一次 */
const INTRO_STEPS_KEY = 'cy_intro_steps_seen_v1'
const introStepsUnseen = () => { try { return !wx.getStorageSync(INTRO_STEPS_KEY) } catch (e) { return false } }
const markIntroStepsSeen = () => { try { wx.setStorageSync(INTRO_STEPS_KEY, 1) } catch (e) {} }

const data = {
  tail: 0,       // 故事最底下临时垫的高度(px),见 story-tail.js
  flowHold: 0,   // proto/flow-1210:玩完到重铺之间,玩法块保持的最小高度(px);0 = 不撑
  walkPill: { min: false, on: 0, ms: '', held: '', voice: '' },   // 2026-12-14 业主:held 手上那段旁白的 key(在念 / 暂停着),胶囊变播放器;voice 本章带配音的段的 key(换行隔开),有才出胶囊、水位按它算
  flowCompass: { needle: null, state: '', text: '' },
  storyLeg: { on: false, all: false, nodes: [], polyline: [], prevName: '' },
  flowBrief: { stats: [], first: null },
  chapterRoute: { minutes: 0, count: 0, stops: [] },
}

function methods() {
  const api = {
    /** rebuild 之后调一次:罗盘针、地图这一段、开场读数。 */
    _flowSync() {
      const d = this.data
      const leg = legView({ nodes: d.nodes, fmNodes: d.fmNodes, nextNode: d.nextNode, chapter: d.chapter })
      const patch = {
        flowCompass: compassView(this._loc, d.nextNode, 0),
        storyLeg: Object.assign({}, leg, { all: !!(d.storyLeg && d.storyLeg.all) }),
        remainText: d.carol ? '' : remainOf(this),   // c1-IMPROVE-4
      }
      if (d.chapterFull && d.lookOn && !d.carol && d.chapter && !d.chapter.ending) {   // 1.06z:圣诞颂歌不规定路线,不出「本章要走 N 站」
        patch.chapterRoute = readingRoute(this._quizNodes ? this._quizNodes(d.nodes) : d.nodes, d.chapter.id, this._routeKm && this._routeKm())
        const k = (d.chapterParas || []).findIndex((p) => p && p.routeBefore)   // proto/read-r7b:第一段那一项上的 route 一起刷新
        if (k >= 0) patch['chapterParas[' + k + '].route'] = patch.chapterRoute
      }
      if (d.storyIntro && d.storyIntro.show) {
        const cards = d.chapterCards || []
        const sum = (f) => cards.reduce((a, c) => a + (parseFloat(f(c)) || 0), 0)
        patch.flowBrief = briefView({ nodes: d.nodes, km: sum((c) => c.mileage), minutes: sum((c) => c.timeText) })
      }
      this.setData(patch)
      if (typeof this._maybeLeg === 'function') this._maybeLeg()
    },
    /** 页面已有的定位回调里调(不新开定位)。只在读数变了才 setData。 */
    _onFlowLocation() {
      if (this._navMove) this._navMove();   // 开着的导航弹层跟着走(map-popup)
      if (PF.has('hud') && this.data.chapterFull) return   // 读的时候不刷罗盘 / 距离读数
      const next = compassView(this._loc, this.data.nextNode, 0)
      const cur = this.data.flowCompass || {}
      if (next.text !== cur.text || next.state !== cur.state || next.needle !== cur.needle) this.setData({ flowCompass: next })
    },
    /** proto/flow-1210 原型 stop.js:30:点完成的站卡 = 轻提示「站名 · 结果」 */
    onDoneStopTap(e) {
      const id = e && e.currentTarget && e.currentTarget.dataset.nodeid
      const card = (this.data.chapterParas || []).concat(...(this.data.chapterPrior || []).map((c) => c.items || [])).find((p) => p.kind === 'stopdone' && sameId(p.nodeId, id))   // STORY-FLOW 1211:前几章的完成卡同样只出提示
      const d = this.data
      if ((d.modern || d.dice && d.dice.on) && !d.carol && !d.isMock && !d.isPreview) {
        if (card && this._cardReview && (d.dice.cards || {})[id] && d.dice.cards[id].review) this._cardReview(id)
        return
      }
      if (card && typeof this.diegetic === 'function') this.diegetic(card.name + ' · ' + (card.mine ? '你的答案 ' + card.mine + ' · 答案 ' + (card.ans || card.result) : card.result))
    },
    /** proto/flow-1210:「继续」之前量一次内嵌玩法块此刻的高度(判定收起之后的样子),写成它的最小高度,再往下走。
     *  「继续」会先清掉玩法数据、等到站 / 提交回包才重铺整章;这段时间块不塌,滚动位置不被顶回去。重铺时归零(openChapterFull)。
     *  正文没开 / 不是内嵌 / 量不到:直接往下走。量的这一下里再点一次不重复继续。 */
    _flowHoldKit(next) {
      if (this._flowHolding) return
      if (this._cardKitLeaving) this._cardKitLeaving()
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
      if (!prev || prev.id !== String(chapter.id) || n <= prev.n) return
      // 末站续写换完成卡也会保留读点。只在本次选择的回执重铺后带一次，弹球下换卡不滚。
      const last = this._quizLast, d = this.data
      const told = last?.picked && d.allDone && !d.sky && !d.carol && d.dice?.on && !this._chapterReadCursor &&
        d.chapterParas.some(p => p.kind === 'stopdone' && sameId(p.nodeId, last.nodeId))
      if (skip && !told || this._quizPin()) return
      if (told && (d.dice.scene !== 'story' || last.touch !== this._storyTouchAt || !last.current())) return
      const touch = this._storyTouchAt, id = this._flowDone.id
      this.createSelectorQuery().select('.chfull__scroll').fields({ node: true, size: true, scrollOffset: true }).exec((res) => {
        const box = res && res[0]
        if (!box || !this.data.chapterFull || !box.node || typeof box.node.scrollTo !== 'function') return
        // 等尺寸时已经换章或玩家接手了，就不再从上一站的位置往下带。
        if (this._playDisposed || (this.data.dice || {}).on && (touch !== this._storyTouchAt || !sameId(id, (this.data.chapter || {}).id))) return
        // KNOWN 13:回到 0 时从 _storyTop 接着带
        const from = box.scrollTop < 1 && this._storyTop > 0 ? this._storyTop : box.scrollTop
        const o = { top: from + flowStep(box.width), animated: !this.data.reducedMotion }
        if (told) return this._diceLook?.scrollTold(box, from, o.top, last, require('./reading-motion.js').READ_TRANSITION_MS)
        if (this._storyTo) this._storyTo(box.node, o); else box.node.scrollTo(o)
      })
    },
    /** 从票夹播完 opening-v2.mp4 进游玩页:首屏拿到首章混音立刻从 10.1 秒接播,覆盖出发前 / 路线飞越 / 章节门整段,不再等到进正文才起播导致中间断流。 */
    _resumeCarolLead() {
      if (!this._carolLead || !this.data.carol || this.data.isPreview || this.data.isMock || this.data.allDone) return
      const ch = this.data.chapter || {}
      if (this._leadOff(ch.id)) { this._carolLead = false; return }
      const hit = (Array.isArray(ch.blocks) ? ch.blocks : []).find((b) => b && typeof b.voice === 'string' && /\/xmas-narr-1-91bcda-s1(?:-80k)?\.m4a(?:\?|$)/.test(b.voice.trim()))
      if (!hit) return
      const raw = hit.voice.trim()
      const url = /^http:\/\//.test(raw) ? raw.replace(/^http:/, 'https:') : raw
      if (!/^https:\/\//.test(url)) return
      const key = String(ch.id) + '|' + String(hit.key || url)
      this._carolLead = false
      // 1.05 carol-taps A15:onLoad 已经在念同一段混音时用同一个文件,后台播放器接着念,不从 10.1 秒重来
      if (typeof this._narration === 'function') this._narration().reveal([{ key, url: leadHeld(this) ? LEAD_URL : url, startTime: 10.1 }])
    },
    /** 票夹「开始游戏」:onLoad 先按首章起播的混音(还不知道进度) */
    _leadClip(topicId) { return { key: String(Number(topicId) + 10) + '|carol-lead', url: LEAD_URL, startTime: 10.1 } },
    /** 1.05 carol-taps A2:这一章不是首章、或首章已有完成站 = 不该接开场混音;onLoad 起播的那段正在念就停掉 */
    _leadOff(id) {
      const off = !id || Number(id) !== Number(this.data.topicId) + 10 || (this.data.nodes || []).some((n) => n && n.done && sameId(n.chapterId, id))
      if (off && leadHeld(this)) this._storyNarration.stop()
      return off
    },
    /** 1.05 carol-taps A6:真的换到下一章时停掉上一章的旁白(包括暂停着的),新章从自己的段落念 */
    _narrNewChapter() { if (this._storyNarration) this._storyNarration.stop() },
    /** 章节配音这一拍念哪些段,返回 [段, 念过的也再念]。平时 = 视口里带配音的段;刚点了「边走边听」= 从屏上这一段到本章末,
     *  屏上和后面都没有带配音的段就从本章头念。lines = chapterParas,list = 各段的位置,box = 滚动区。 */
    _narrPick(lines, list, box) {
      const again = this._narrAgain > Date.now()
      this._narrAgain = 0
      let pick = lines.filter((ln, i) => ln.narrationVoice && list[i] && list[i].bottom > box.top + 80 && (again || list[i].top < box.bottom - 40))
      if (again && !pick.length) pick = lines.filter((ln) => ln.narrationVoice)
      const tracks = pick.map((ln) => ({ key: ln.voiceKey, url: ln.narrationVoice }))
      if (this._carolLead && tracks.length) {
        this._carolLead = false
        // opening-v2 已播过同一混音的前 10.1 秒，只接这一版首章。
        if (!again && /\/xmas-narr-1-91bcda-s1(?:-80k)?\.m4a(?:\?|$)/.test(tracks[0].url)) tracks[0].startTime = 10.1
      }
      return this._following ? [tracks, again, true] : [tracks, again]
    },
    /** 2026-12-14 业主「边走边听 = 后台念 + 正文里能暂停、继续,没有另一页」:旁白在手上 → 暂停 ⇄ 继续;不在手上 → 从屏上这一段念到本章末(念过的也再念)。 */
    onWalkVoice() { const sn = this._storyNarration; if (sn && sn.held()) { if (sn.playing()) sn.pause(); else sn.resume() } else { this._narrAt = 0; this._narrAgain = Date.now() + 1500; this.measureChapter() } },
    _flowScroll(e) {
      const d = this.data
      if (!d.chapterFull || !d.walkPill.voice) return   // 胶囊不在屏上就不写
      const det = (e && e.detail) || {}
      if (this._dice) { this._dice.scroll(det.scrollTop); return }   // 掷骰的主题照网页:停 0.9 秒就展开
      this._pillState = this._pillState || { last: 0, acc: 0, min: false }
      if (!this._flowViewH) { try { this._flowViewH = (wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()).windowHeight || 0 } catch (err) { this._flowViewH = 0 } }
      const min = pillTuck(this._pillState, det.scrollTop, det.scrollHeight, this._flowViewH)
      if (min !== null) this.setData({ 'walkPill.min': min })
    },
    toggleStoryLeg() { this.setData({ 'storyLeg.all': !(this.data.storyLeg && this.data.storyLeg.all) }) },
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
    },
    /** 回前台(onShow):_stopFlow 清掉的东西接回来。胶囊还没滑上来(3.2 秒内切了后台)就重数一次。 */
    _resumeFlow() {
      if (!this.data.chapterFull) return
      if (this._resumeTold) { const settle = this._resumeTold; this._resumeTold = null; settle() }
      const pill = this.data.walkPill || {}
      if (!pill.on && !this._walkPillT && !this._walkPillPending) this._walkPillArm(true)
    },
  }
  return api
}

module.exports = {
  introStepsUnseen, markIntroStepsSeen, INTRO_STEPS_KEY,
  data, methods, compassView, legView, briefView, pillTuck, chapterStops, needleAngle, walkMinutes,
  distanceText, stripNo, readingRoute, placeRoute, placeChapterCover, flowStep, doneStopCard, opensInPlace, seenParas, attachRide, detachRide, notifyRide, WALK_M_PER_MIN,
}
