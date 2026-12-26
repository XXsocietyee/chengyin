'use strict'
// 罗盘弹出下一站：什么时候出、收、落进正文，点下去叫谁。只有 dice.on 时由 dice-run.js 建；没开掷骰的主题不会走到这里。
// 卡自己怎么画、怎么走在 playrun/components/story-next。和正文末尾那一头约好的几样都在 data.dice：
//   seatH  卡多高（px），卡一挂上就写          gate   末尾的空位进没进屏，另一头写
//   going  {id, state}：sent 按下、wait 三个点、late 再试一次，另一头写
const { compassView } = require('./flow-walk.js'), { haversine } = require('../../../utils/geo.js')
const { skippedOnly } = require('./run-start-mode.js')
const IDLE = 6000, SCROLL = 14, CALM = 160, TICK = 100
const PACE = 80        // 一分钟走多少米（网页 next.js WALK_M）
const FADE = 160       // 落下来以前，字先淡这么久
const BACK = 24          // 往回滑多少才算离开那张卡
const SOFT = 20          // 正文收底那一段渐隐的一半，同 story-veil/model.js 的 FADE
const D0 = 60, GAP = 6 // 罗盘直径；卡离罗盘多远。同组件 move.js
/* 盖在正文上面的：开着就不出（同 playrun/story/way.js） */
const LAYERS = ['sheet', 'album', 'chapterPick', 'chapterGate', 'playKit', 'advancedPlay', 'quiz', 'journeyCheck', 'helpPanel', 'roleCard', 'medal', 'frag', 'leavePop', 'sceneConfirm', 'storyIntro', 'routeFly', 'chapStory', 'mapPopup', 'evidence', 'casebook', 'journeyRewards', 'clueDrawer', 'storyTasks', 'kitStart']
const FLAGS = ['storyMap', 'sessionToolsOpen', 'showJournal', 'showFinish', 'themeBackpackOpen', 'pSheet', 'chEnter', 'isPreview', 'isMock']
const same = (a, b) => a != null && b != null && String(a) === String(b)
const placed = (n) => !!(n && Number(n.lat) && Number(n.lng) && Math.abs(n.lat) <= 90 && Math.abs(n.lng) <= 180)

/** 下一站。没有、不在这一章都是 null。在家（这一站不用走过去）就写后面第一个要走过去的，ahead：只指路，不算到站 */
function station(d) {
  const n = d.nextNode, ch = d.chapter || {}, all = d.nodes || []
  if (!n || d.allDone || d.isPreview || d.isMock || ch.ending || ch.opening) return null
  const i = all.findIndex((x) => same(x.nodeId, n.nodeId)), to = all[i] || n
  if (to.done || to.locked || skippedOnly(to) || (to.chapterId != null && ch.id != null && !same(to.chapterId, ch.id))) return null
  if (to.name && (placed(n) || to.address)) return Object.assign({}, to, { lat: n.lat, lng: n.lng })
  const far = all.slice(i + 1).find((x) => !x.done && !skippedOnly(x) && !x.locked && x.name && placed(x))
  return far ? { nodeId: far.nodeId, lat: far.lat, lng: far.lng, name: '下一站', ahead: true } : null
}
/** 没定位时按上一站到这一站算：上一站刚做完，人就在那儿。太远的不写 */
function fromLast(d, n) {
  const all = d.nodes || [], i = all.findIndex((x) => same(x.nodeId, n.nodeId)), was = all.slice(0, Math.max(0, i)).filter((x) => x.done && !skippedOnly(x) && placed(x)).pop()
  const min = was && placed(n) ? Math.ceil(haversine(Number(was.lat), Number(was.lng), Number(n.lat), Number(n.lng)) / PACE) : 0
  return min > 60 ? 0 : min
}
/** 远、到了、没定位；几分钟 */
function where(d, n, loc) {
  if (d.netOff) return { s: 'far', min: 0, needle: null }
  const c = (n.ahead ? compassView(loc, n, 0) : d.flowCompass) || {}
  if (n.ahead && (!d.gpsOk || !loc || !Number.isFinite(c.needle))) return { s: 'far', min: 0, needle: null }
  if (c.state === 'here' && !n.ahead && d.gpsOk && loc && placed(n)) return { s: 'near', min: 0, needle: null }
  if (!d.gpsOk || !loc || !placed(n) || !Number.isFinite(c.needle)) return { s: 'noloc', min: fromLast(d, n), needle: null }
  const v = /^([\d.]+)\s*(公里|千米|km|米|m)/i.exec(c.text || (n.ahead ? '' : d.storyDistText) || ''), m = v ? Number(v[1]) * (/公里|千米|km/i.test(v[2]) ? 1000 : 1) : 0
  return { s: 'far', min: m ? Math.max(1, Math.ceil(m / PACE)) : 0, needle: c.needle }
}
/** 故事页在读、上面什么都没有。解锁徽章那一条压在章底，落在那儿的卡先让开，点了「继续」再落 */
function clear(d, dial = false) {
  // 离线只放开罗盘。下一站卡和正文落位等复网再恢复。
  if (d.netOff && (!dial || d.timeBanner)) return false
  const s = d.dice || {}
  return !!d.chapterFull && (!d.order || d.order === 'read') && !s.lock && !s.veil && !s.fly && !s.got && !s.hud && (!s.scene || ['story', 'read', 'off'].includes(s.scene)) && !FLAGS.some((k) => !!d[k]) && (d.netOff || !/重试/.test(d.routeNotice || '')) && !(d.timeBanner && !s.gate) && !(d.rewardDrop && d.rewardDrop.show && s.gate) && !LAYERS.some((k) => !!(d[k] && d[k].show))
}
/** 顶栏下面有断网、同步那条（倒计时一直在，章首自己多让一截，见 index.wxss 的 is-bar）。正文在最上头时没有字滑到条底下，渐隐收进条里，不把章首那行小字吃淡 */
const bar = (d) => !d.timeBanner && !!(d.netOff || d.routeCopy || d.routeNotice)
const height = (W, two) => (two ? (W < 360 ? 116 : 108) : W < 360 ? 84 : 88)

/** page 故事页，put 写 dice.* */
function create(page, put, now) {
  const clock = now || Date.now, { windowWidth: W, windowHeight: H } = wx.getWindowInfo()
  let mode = 'dial', st = null, seen = false, touched = 0, last = 0, y0 = 0, y = 0, calm = 0, back = false, seat = null, asking = false, tried = 0, ate = -1e9, edge = null, spot = null, linked = false, dead = false, landT = 0, was = '', flow = false, away = null, landing = false, endAt = 0
  const d = () => page.data
  const calmNow = () => clear(d()) && !page._chEnterPending
  /** 同一站换了章也算新的：每章开头都弹一次 */
  const tag = (n) => (n ? [(d().chapter || {}).id, n.nodeId].join('|') : '')
  const top = () => (spot ? spot.y : d().chrome.contentTop)
  const going = () => { const g = d().dice.going; return g && st && same(g.id, st.nodeId) && ['sent', 'wait', 'late'].includes(g.state) ? g.state : hold() ? 'sent' : '' }
  /** 这一站正在开、题还没盖上来：卡按着的样子原地留着。先收掉的话正文空一块，罗盘还会闪一下（12-24 真机） */
  function hold() { const x = d(), a = x.advancedPlay || {}, k = x.playKit || {}; return !!(mode !== 'dial' && st && x.dice.on && a.show && !a.err && same((a.node || {}).nodeId, st.nodeId) && !(x.quiz || {}).veil && !(k.kit && !k.quiz)) }

  function paint() {
    if (dead) return
    if (!st || d().navMap) { if (d().dice.next) { put({ next: null, inn: null }); linked = false; edges() } return }
    const w = where(d(), st, page._loc), on = clear(d(), mode === 'dial') || mode !== 'dial' && d().dice.lock && !!going() || hold()
    const fresh = !d().dice.next, next = { id: st.nodeId, name: String(st.name), addr: st.ahead || st.addressHidden ? '' : String(st.address || ''), s: w.s, min: w.min, needle: w.needle, map: placed(st), x: 16, y: top(), w: W, mode, seat, top: y, going: going(), back: back && w.s === 'noloc', off: !on, flow }
    // 手机上外框只罩住接手指的那一块：罗盘，或者罗盘连着下面展开的卡
    if (page._sky) next.box = `left:16px;top:${next.y}px;width:${mode === 'open' ? W - 32 : D0}px;height:${mode === 'open' ? D0 + GAP + height(W, w.s === 'noloc') : D0}px;${!on || flow || mode === 'end' ? 'pointer-events:none' : ''}`
    // 手机上落好以后换成正文里真放着的那一张：跟着正文滑，不用谁去挪它
    put({ seatH: height(W, w.s === 'noloc'), next, inn: page._sky ? Object.assign({}, next, { x: 0, y: 0, mode: 'end', seat: { x: 0, y: 0, s: 0 }, top: 0, flow: false, inn: true, box: 'in', off: !on || !flow }) : null })
    if (fresh) edges()
    if (!linked) link()
    if (!spot) measure()
  }
  /** 卡挂上以后把页面交给它 */
  function link() {
    const c = page.selectComponent && page.selectComponent('#diceNav')
    if (!c || !c.link) return
    linked = true
    c.link({ host: page })
  }
  /** 原来那个罗盘在哪，卡就从哪长出来 */
  function measure() {
    spot = { y: d().chrome.contentTop }
    page.createSelectorQuery().select('.fx-story__compass').boundingClientRect((r) => { if (!dead && r && r.height && r.top > 0 && Math.abs(r.top - spot.y) > 0.5) { spot = { y: r.top }; paint() } }).exec()
  }
  /** 展开着的时候正文从卡下面开始，不盖正在读的那几行 */
  const chart = () => (d().navMap ? d().chrome.contentTop + 272 * W / 750 : 0)   // 小地图和收起它的那颗：字也从它们下面开始，不压半行
  const under = () => (mode === 'open' ? top() + D0 + GAP + height(W, where(d(), st, page._loc).s === 'noloc') + 3 - (y > 2 ? 0 : SOFT) : 0)   // 正文在最上头时没有字滑到卡底下，渐隐收进卡里，不把章名吃淡
  function edges() { if (edge) put({ edge }) }
  function to(m) { if (mode === m) return; mode = m; flow = false; paint(); edges() }
  function open() { if (!st || mode !== 'dial') return; seen = true; y0 = y; touched = clock(); page.onDiceFeel({ detail: { name: 'tap' } }); to('open') }
  function shut() { if (mode !== 'open') return; to('dial') }
  const soft = (v) => { if (!d().reducedMotion) put({ soft: v }) }

  /** 空位在哪。每次问都回一句，只回一次：false 不能落，null 能落但没量到 */
  function find(cb) {
    if (asking) { cb(false); return }
    if (page._sky) {   // 问正文里那张自己。不回话也照样落：直接在正文里出来
      const c = page.selectComponent && page.selectComponent('#nextCard'); let told = false
      if (!c || !c.spot) { cb(false); return }
      asking = true
      const got = (r) => { if (told) return; told = true; clearTimeout(late); asking = false; cb(dead || !d().dice.gate ? false : r ? { x: Math.round(r.left), y: Math.round(r.top * 10) / 10, s: y, max: 0 } : null) }, late = setTimeout(got, 400)
      c.spot(got); return
    }
    asking = true
    let told = false; const late = setTimeout(() => { if (told) return; told = true; asking = false; cb(false) }, 400)   // Skyline 里不在屏上的不回话
    const got = (r) => {
      if (told) return; told = true; clearTimeout(late); asking = false
      const a = r && r[0], b = r && r[1]
      if (dead || !a || !a.width || !(d().dice.gate)) { cb(false); return }
      cb({ x: Math.round(a.left), y: Math.round(a.top * 10) / 10, s: b ? b.scrollTop || 0 : y, max: b && b.scrollHeight ? Math.max(0, b.scrollHeight - (d().tail || 0) - b.height) : 0 })
    }
    page.createSelectorQuery().select('#nextSeat').boundingClientRect().select('.chfull__scroll').fields({ rect: true, size: true, scrollOffset: true }).exec(got)
  }
  /** 一次只落一张：手机回得慢，前一次还没落完又来一次，两次互相作废，字就一直藏着。藏了的字，落不成一定还回来 */
  function land() {
    if (landing) return
    landing = true
    find((s) => {
      if (s === false || dead || d().netOff || !st || mode === 'end') { landing = false; return }
      seen = true; soft('transition:opacity .16s;opacity:.6;')   // 淡一点让卡飞过去，不整屏清空
      landT = setTimeout(() => {
        landT = 0
        find((q) => { landing = false; if (dead) return; if (q === false || d().netOff || !st) { soft(''); return } seat = q; endAt = clock(); to('end'); if (!q) rest() })
      }, d().reducedMotion ? 0 : FADE)
    })
  }
  /** 落好了：换正文里那张 */
  function rest() { if (mode !== 'end') return; if (page._sky && !flow) { flow = true; paint() } soft('transition:opacity .22s;') }
  function lift() { if (mode === 'end') { to('dial'); soft('') } }

  /** 往回滑，卡的下边滑进底下渐隐那一段：整张收回罗盘，不切掉半张。再往下滑过这里才又落下来；头一回落不拦 */
  function cut() {
    if (mode !== 'end' || !flow || !seat || !edge || y > seat.s - BACK) return
    if (seat.y + seat.s - y + height(W, where(d(), st, page._loc).s === 'noloc') > H - edge.bottom - SOFT) { away = y; lift() }
  }

  /** 每 0.1 秒看一眼 */
  function tick() {
    if (dead || page._playDisposed || page._themeHidden) return
    if (hold()) { paint(); return }
    const n = clock(), next = station(d())
    if (tag(next) !== was) {
      was = tag(next); if (st) { calm = n + (mode === 'dial' ? 0 : 700); back = false }   // 旧的那张先缩回去
      if (mode !== 'dial') { mode = 'dial'; soft(''); edges() }
      st = next; seen = false; seat = away = null
      if (st && d().navMap && page.foldNavMap) page.foldNavMap()
    } else if (next) st = next
    paint()
    if (!st) return
    if (!d().dice.gate || d().netOff) lift()
    if (away !== null && y > away + SCROLL) away = null
    if (mode === 'end' && !flow && n - endAt > 1200) rest()   // 组件没说停稳（刚进页就在底下）：字和卡照样出来
    if (!calmNow() || n < calm) {
      if (mode === 'open') { if (clear(d())) touched = Math.max(touched, n - IDLE + 1500); else shut() }
      return
    }
    if (d().dice.gate && mode !== 'end' && away === null && n - tried > 500) { tried = n; land() }
    if (mode === 'end' && !flow && d().dice.gate && n - tried > 1000 && n - last > CALM) { tried = n; find((q) => { if (q && mode === 'end' && seat && Math.abs(q.y + q.s - seat.y - seat.s) > 1) { seat = q; paint() } }) }
    if (mode === 'open' && where(d(), st, page._loc).s !== 'near' && n - touched > IDLE) { shut(); return }
    if (!seen && mode === 'dial' && !d().dice.gate && !lead()) open()
  }

  /** 章首已经有一张卡写着这一站：罗盘不再弹一遍（业主 12-26） */
  function lead() { const x = (d().dice.leads || {})[(d().chapter || {}).id]; return !!x && (same(x.id, st.nodeId)) }

  /** 到了、我到了：交给页面的 goStop；还没有它就走 story-stop 的那一条 */
  function here() {
    if (d().netOff || !st || st.ahead || going() === 'sent' || going() === 'wait') return false
    if (typeof page.goStop === 'function') return page.goStop(st.nodeId) === true
    const w = d().dice.way
    if (page._wayStopTap && w && w.stop && same(w.stop.id, st.nodeId)) page._wayStopTap('stop-arrive'); else page.onStoryDone()
    return true
  }
  function leave() {
    if (!st || !placed(st)) return
    if (st.ahead) { page.openNextStopNav(st); return }
    const w = d().dice.way
    if (where(d(), st, page._loc).s === 'noloc') back = true
    if (page._wayStopTap && w && w.stop && same(w.stop.id, st.nodeId)) page._wayStopTap('stop-how'); else page.openNextStopNav()
    paint()
  }
  function act(type) {
    touched = clock()
    if (d().netOff) {
      if (type === 'next-dial' && st && clear(d(), true)) page.openStoryMap()
      return
    }
    if (type === 'next-here') here()
    else if (type === 'next-go') leave()
    else if (type === 'next-dial') {
      if (mode === 'dial' && st && where(d(), st, page._loc).s !== 'far') { open(); return }   // 已经到了、没定位：先给那张卡，小地图上也没有自己
      if (mode === 'open') { mode = 'dial'; edges() }
      page.onNavTap()   // 罗盘 → 小地图
    }
    else if (type === 'next-set') rest()
  }
  const tap = page.onStoryTap
  if (tap) page.onStoryTap = function () { if (clock() - ate < 600) { ate = -1e9; return undefined } return tap.apply(page, arguments) }   // 点别处只是收起来，不顺手翻下去
  const timer = setInterval(tick, TICK)
  return {
    act, tick, open, here,
    /** 手指落在卡外面才收；落在罗盘和卡上只算还在看 */
    touch(e) {
      if (mode !== 'open') return
      const t = ((e && (e.touches || e.changedTouches)) || [])[0], h = D0 + GAP + height(W, where(d(), st, page._loc).s === 'noloc')
      if (t && t.clientX >= 16 && t.clientX <= W - 16 && t.clientY >= top() && t.clientY <= top() + h) { touched = clock(); return }
      shut(); ate = clock()
    },
    scroll(e) {
      const head = y <= 2; y = ((e && e.detail) || {}).scrollTop || 0; last = clock()
      if (head !== y <= 2 && bar(d())) edges()
      if (page._following) y0 = y   // 正文自己跟着往下走，不是玩家的手
      else if (mode === 'open' && Math.abs(y - y0) > SCROLL) shut()
      else cut()
    },
    locate() { if (page._leadLay) page._leadLay(); paint(); if (page._diceMapSync) page._diceMapSync() },
    /** 页面量好的两头：展开着时上面让到卡底下 */
    edge(e) { edge = e; if (bar(d()) && y <= 2 && !chart()) e = { top: e.top - SOFT, bottom: e.bottom }; const t = Math.max(chart(), st ? under() : 0); return t > e.top ? { top: t, bottom: e.bottom } : e },
    get mode() { return mode },
    free() { dead = true; clearInterval(timer); clearTimeout(landT); if (tap) page.onStoryTap = tap },
  }
}
module.exports = { PACE, placed, create, station, where, clear, height, IDLE }
