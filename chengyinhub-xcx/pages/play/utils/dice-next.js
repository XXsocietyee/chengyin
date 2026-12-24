'use strict'
// 罗盘弹出下一站：什么时候出、收、落进正文，点下去叫谁。只有 dice.on 时由 dice-run.js 建；没开掷骰的主题不会走到这里。
// 卡自己怎么画、怎么走在 playrun/components/story-next。和正文末尾那一头约好的几样都在 data.dice：
//   seatH  卡多高（px），卡一挂上就写          gate   末尾的空位进没进屏，另一头写
//   going  {id, state}：sent 按下、wait 三个点、late 再试一次，另一头写
const { compassView } = require('./flow-walk.js')
const IDLE = 6000, SCROLL = 14, CALM = 160, TICK = 100
const PACE = 80        // 一分钟走多少米（网页 next.js WALK_M）
const FADE = 160       // 落下来以前，字先淡这么久
const D0 = 46, GAP = 6 // 罗盘直径；卡离罗盘多远。同组件 move.js
/* 盖在正文上面的：开着就不出（同 playrun/story/way.js） */
const LAYERS = ['sheet', 'album', 'chapterPick', 'chapterGate', 'playKit', 'advancedPlay', 'quiz', 'journeyCheck', 'helpPanel', 'roleCard', 'medal', 'frag', 'leavePop', 'sceneConfirm', 'storyIntro', 'routeFly', 'chapStory', 'mapPopup', 'evidence', 'casebook', 'journeyRewards', 'clueDrawer', 'storyTasks', 'kitStart']
const FLAGS = ['storyMap', 'sessionToolsOpen', 'showJournal', 'showFinish', 'netOff', 'themeBackpackOpen', 'pSheet', 'chEnter', 'isPreview', 'isMock']
const same = (a, b) => a != null && b != null && String(a) === String(b)
const placed = (n) => !!(Number(n.lat) && Number(n.lng))

/** 下一站。没有、不在这一章都是 null。在家（这一站不用走过去）就写后面第一个要走过去的，ahead：只指路，不算到站 */
function station(d) {
  const n = d.nextNode, ch = d.chapter || {}, all = d.nodes || []
  if (!n || d.allDone || d.isPreview || d.isMock || ch.ending || ch.opening) return null
  const i = all.findIndex((x) => same(x.nodeId, n.nodeId)), to = all[i] || n
  if (to.done || (to.chapterId != null && ch.id != null && !same(to.chapterId, ch.id))) return null
  if (to.name && (placed(n) || to.address)) return Object.assign({}, to, { lat: n.lat, lng: n.lng })
  const far = all.slice(i + 1).find((x) => !x.done && x.name && placed(x))
  return far ? Object.assign({}, far, { ahead: true }) : null
}
/** 远、到了、没定位；几分钟 */
function where(d, n, loc) {
  const c = (n.ahead ? compassView(loc, n, 0) : d.flowCompass) || {}
  if (n.ahead && (!d.gpsOk || !loc || c.needle == null)) return { s: 'far', min: 0, needle: null }
  if (c.state === 'here' && !n.ahead) return { s: 'near', min: 0, needle: null }
  if (!d.gpsOk || !loc || !placed(n) || c.needle == null) return { s: 'noloc', min: 0, needle: null }
  const v = /^([\d.]+)\s*(公里|千米|km|米|m)/i.exec(c.text || (n.ahead ? '' : d.storyDistText) || ''), m = v ? Number(v[1]) * (/公里|千米|km/i.test(v[2]) ? 1000 : 1) : 0
  return { s: 'far', min: m ? Math.max(1, Math.ceil(m / PACE)) : 0, needle: c.needle }
}
/** 故事页在读、上面什么都没有 */
function clear(d) {
  const s = d.dice || {}
  return !!d.chapterFull && (!d.order || d.order === 'read') && !s.lock && !s.veil && !s.fly && !s.got && !s.hud && (!s.scene || ['story', 'read', 'off'].includes(s.scene)) && !FLAGS.some((k) => !!d[k]) && !/重试/.test(d.routeNotice || '') && !LAYERS.some((k) => !!(d[k] && d[k].show))
}
const height = (W, two) => (two ? (W < 360 ? 116 : 108) : W < 360 ? 84 : 88)

/** page 故事页，put 写 dice.* */
function create(page, put, now) {
  const clock = now || Date.now, W = wx.getWindowInfo().windowWidth
  let mode = 'dial', st = null, seen = false, touched = 0, last = 0, y0 = 0, y = 0, calm = 0, back = false, seat = null, asking = false, tried = 0, ate = -1e9, edge = null, spot = null, linked = false, dead = false, landT = 0, was = '', flow = false
  const d = () => page.data
  const calmNow = () => clear(d()) && !page._chEnterPending
  /** 同一站换了章也算新的：每章开头都弹一次 */
  const tag = (n) => (n ? [(d().chapter || {}).id, n.nodeId].join('|') : '')
  const top = () => (spot ? spot.y : d().chrome.contentTop)
  const going = () => { const g = d().dice.going; return g && st && same(g.id, st.nodeId) && ['sent', 'wait', 'late'].includes(g.state) ? g.state : '' }

  function paint() {
    if (dead) return
    if (!st || d().navMap) { if (d().dice.next) { put({ next: null, inn: null }); linked = false; edges() } return }
    const w = where(d(), st, page._loc), on = clear(d()) || mode !== 'dial' && d().dice.lock && !!going()
    const fresh = !d().dice.next, next = { id: st.nodeId, name: String(st.name), s: w.s, min: w.min, needle: w.needle, map: placed(st), x: 16, y: top(), w: W, mode, seat, top: y, going: going(), back: back && w.s === 'noloc', off: !on, flow }
    // 手机上落好以后换成正文里真放着的那一张：跟着正文滑，不用谁去挪它
    put({ seatH: height(W, w.s === 'noloc'), next, inn: page._sky ? Object.assign({}, next, { x: 0, y: 0, mode: 'end', seat: { x: 0, y: 0, s: 0 }, top: 0, flow: false, inn: true, off: !on || !flow }) : null })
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
  const under = () => (mode === 'open' ? top() + D0 + GAP + height(W, where(d(), st, page._loc).s === 'noloc') + 3 : 0)
  function edges() { if (edge) put({ edge }) }
  function to(m) { if (mode === m) return; mode = m; flow = false; paint(); edges() }
  function open() { if (!st || mode !== 'dial') return; seen = true; y0 = y; touched = clock(); page.onDiceFeel({ detail: { name: 'tap' } }); to('open') }
  function shut() { if (mode !== 'open') return; to('dial') }
  const soft = (v) => { if (!d().reducedMotion) put({ soft: v }) }

  /** 空位在哪：没有就不落、不报错 */
  function find(cb) {
    if (asking) return
    if (page._sky) {   // 问正文里那张自己。不回话也照样落：直接在正文里出来
      const c = page.selectComponent && page.selectComponent('#nextCard'); let told = false
      if (!c || !c.spot) return
      asking = true
      const got = (r) => { if (told) return; told = true; clearTimeout(late); asking = false; if (!dead && d().dice.gate) cb(r ? { x: Math.round(r.left), y: Math.round(r.top * 10) / 10, s: y, max: 0 } : null) }, late = setTimeout(got, 400)
      c.spot(got); return
    }
    asking = true
    const late = setTimeout(() => { asking = false }, 400); let told = false   // Skyline 里不在屏上的不回话
    const got = (r) => {
      if (told) return; told = true; clearTimeout(late); asking = false
      const a = r && r[0], b = r && r[1]
      if (dead || !a || !a.width || !(d().dice.gate)) return
      cb({ x: Math.round(a.left), y: Math.round(a.top * 10) / 10, s: b ? b.scrollTop || 0 : y, max: b && b.scrollHeight ? Math.max(0, b.scrollHeight - (d().tail || 0) - b.height) : 0 })
    }
    page.createSelectorQuery().select('#nextSeat').boundingClientRect().select('.chfull__scroll').fields({ rect: true, size: true, scrollOffset: true }).exec(got)
  }
  function land() {
    find((s) => {
      if (!st || mode === 'end' || landT) return
      seen = true; soft('transition:opacity .16s;opacity:0;')
      landT = setTimeout(() => { landT = 0; if (dead) return; if (!st || !d().dice.gate) { soft(''); return } find((q) => { seat = q; to('end'); if (!q) rest() }); setTimeout(() => { if (!dead && mode !== 'end') soft('') }, 450) }, d().reducedMotion ? 0 : FADE)
    })
  }
  /** 落好了：换正文里那张 */
  function rest() { if (mode !== 'end') return; if (page._sky && !flow) { flow = true; paint() } soft('transition:opacity .22s;') }
  function lift() { if (mode === 'end') { to('dial'); soft('') } }

  /** 每 0.1 秒看一眼 */
  function tick() {
    if (dead || page._playDisposed || page._themeHidden) return
    const n = clock(), next = station(d())
    if (tag(next) !== was) {
      was = tag(next); if (st) { calm = n + (mode === 'dial' ? 0 : 700); back = false }   // 旧的那张先缩回去
      if (mode !== 'dial') { mode = 'dial'; soft(''); edges() }
      st = next; seen = false; seat = null
      if (st && d().navMap && page.foldNavMap) page.foldNavMap()
    } else if (next) st = next
    paint()
    if (!st) return
    if (!d().dice.gate) lift()
    if (!calmNow() || n < calm) {
      if (mode === 'open') { if (clear(d())) touched = Math.max(touched, n - IDLE + 1500); else shut() }
      return
    }
    if (d().dice.gate && mode !== 'end' && n - tried > 500) { tried = n; land() }
    if (mode === 'end' && !flow && d().dice.gate && n - tried > 1000 && n - last > CALM) { tried = n; find((q) => { if (q && mode === 'end' && seat && Math.abs(q.y + q.s - seat.y - seat.s) > 1) { seat = q; paint() } }) }
    if (mode === 'open' && where(d(), st, page._loc).s !== 'near' && n - touched > IDLE) { shut(); return }
    if (!seen && mode === 'dial' && !d().dice.gate) open()
  }

  /** 到了、我到了：交给页面的 goStop；还没有它就走 story-stop 的那一条 */
  function here() {
    if (!st || st.ahead || going() === 'sent' || going() === 'wait') return false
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
    if (type === 'next-here') here()
    else if (type === 'next-go') leave()
    else if (type === 'next-dial') {
      if (mode === 'dial' && st && where(d(), st, page._loc).s === 'near') { open(); return }   // 已经到了：先给「到了」那张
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
    /** 手指落在卡外面 */
    touch() { if (mode === 'open') { shut(); ate = clock() } },
    scroll(e) {
      y = ((e && e.detail) || {}).scrollTop || 0; last = clock()
      if (page._following) y0 = y   // 正文自己跟着往下走，不是玩家的手
      else if (mode === 'open' && Math.abs(y - y0) > SCROLL) shut()
    },
    locate() { paint(); if (page._diceMapSync) page._diceMapSync() },
    /** 页面量好的两头：展开着时上面让到卡底下 */
    edge(e) { edge = e; const t = Math.max(chart(), st ? under() : 0); return t > e.top ? { top: t, bottom: e.bottom } : e },
    get mode() { return mode },
    free() { dead = true; clearInterval(timer); clearTimeout(landT); if (tap) page.onStoryTap = tap },
  }
}
module.exports = { PACE, create, station, where, clear, height, IDLE }
