'use strict'
// 罗盘弹出下一站：什么时候出、收、落进正文，点下去叫谁。只有 dice.on 时由 dice-run.js 建；没开掷骰的主题不会走到这里。
// 卡自己怎么画、怎么走在 playrun/components/story-next。和正文末尾那一头约好的几样都在 data.dice：
//   seatH  卡多高（px），卡一挂上就写          gate   末尾的空位进没进屏，另一头写
//   going  {id, state}：sent 按下、wait 三个点、late 再试一次，另一头写
const IDLE = 6000, READ = 3000, SCROLL = 14, DOWN = 24, CALM = 160, FREE = 450, TICK = 100
const PACE = 80        // 一分钟走多少米（网页 next.js WALK_M）
const FADE = 160       // 落下来以前，字先淡这么久
const SET = 640        // 卡落稳要这么久，之后字再回来
const D0 = 46, GAP = 6 // 罗盘直径；卡离罗盘多远。同组件 move.js
/* 盖在正文上面的：开着就不出（同 playrun/story/way.js） */
const LAYERS = ['sheet', 'album', 'chapterPick', 'chapterGate', 'playKit', 'advancedPlay', 'quiz', 'journeyCheck', 'helpPanel', 'roleCard', 'medal', 'frag', 'leavePop', 'sceneConfirm', 'storyIntro', 'routeFly', 'chapStory', 'mapPopup', 'evidence', 'casebook', 'journeyRewards', 'clueDrawer', 'storyTasks', 'kitStart']
const FLAGS = ['storyMap', 'sessionToolsOpen', 'showJournal', 'showFinish', 'netOff', 'themeBackpackOpen', 'pSheet', 'chEnter', 'isPreview', 'isMock']
const same = (a, b) => a != null && b != null && String(a) === String(b)
const placed = (n) => !!(Number(n.lat) && Number(n.lng))

/** 下一站。没有、不在这一章、在家（一站要走过去的都没有）都是 null */
function station(d) {
  const n = d.nextNode, ch = d.chapter || {}
  if (!n || d.allDone || d.isPreview || d.isMock || ch.ending || ch.opening || ch.home || n.home) return null
  const to = (d.nodes || []).find((x) => same(x.nodeId, n.nodeId)) || n
  if (to.done || !to.name || (to.chapterId != null && ch.id != null && !same(to.chapterId, ch.id)) || (!placed(n) && !to.address)) return null
  return Object.assign({}, to, { lat: n.lat, lng: n.lng })
}
/** 远、到了、没定位；几分钟 */
function where(d, n, loc) {
  const c = d.flowCompass || {}
  if (c.state === 'here') return { s: 'near', min: 0, needle: null }
  if (!d.gpsOk || !loc || !placed(n) || c.needle == null) return { s: 'noloc', min: 0, needle: null }
  const v = /^([\d.]+)\s*(公里|千米|km|米|m)/i.exec(c.text || d.storyDistText || ''), m = v ? Number(v[1]) * (/公里|千米|km/i.test(v[2]) ? 1000 : 1) : 0
  return { s: 'far', min: m ? Math.max(1, Math.ceil(m / PACE)) : 0, needle: c.needle }
}
/** 故事页在读、上面什么都没有 */
function clear(d) {
  const s = d.dice || {}
  return !!d.chapterFull && (!d.order || d.order === 'read') && !s.lock && !s.veil && !s.fly && !s.got && !s.hud && (!s.scene || ['story', 'read', 'off'].includes(s.scene)) && !FLAGS.some((k) => !!d[k]) && !LAYERS.some((k) => !!(d[k] && d[k].show))
}
const height = (W, two) => (two ? (W < 360 ? 116 : 108) : W < 360 ? 84 : 88)

/** page 故事页，put 写 dice.* */
function create(page, put, now) {
  const clock = now || Date.now, W = wx.getWindowInfo().windowWidth
  let mode = 'dial', st = null, seen = false, moved = false, at = 0, free = 0, touched = 0, last = 0, y0 = 0, top0 = 0, y = 0, calm = 0, back = false, seat = null, asking = false, tried = 0, ate = -1e9, edge = null, spot = null, linked = false, dead = false, landT = 0, wakeT = 0, from = 0
  const d = () => page.data
  const talking = () => { const c = page._diceStage && page._diceStage.selectComponent && page._diceStage.selectComponent('#pet'); return !!(c && c.data && c.data.say) }
  const calmNow = () => clear(d()) && !page._chEnterPending && !talking()
  /** 第一段出完了没有 */
  const wrote = () => { const p = (d().chapterParas || []).find((x) => x && x.kind === 'text'); return !page._firstWait && (!p || p.in !== false) && clock() >= (page._penFree || 0) }
  const top = () => (spot ? spot.y : d().chrome.contentTop)
  const going = () => { const g = d().dice.going; return g && st && same(g.id, st.nodeId) && ['sent', 'wait', 'late'].includes(g.state) ? g.state : '' }

  function paint() {
    if (dead) return
    if (!st || d().navMap) { if (d().dice.next) { put({ next: null }); linked = false } return }
    const w = where(d(), st, page._loc), on = clear(d()) || mode !== 'dial' && d().dice.lock && !!going()
    put({ seatH: height(W, w.s === 'noloc'), next: { id: st.nodeId, name: String(st.name), s: w.s, min: w.min, needle: w.needle, map: placed(st), x: 16, y: top(), w: W, mode, seat, top: from, going: going(), back: back && w.s === 'noloc', off: !on } })
    if (!linked) link()
    if (!spot) measure()
  }
  /** 卡挂上以后把滚动位置交给它 */
  function link() {
    const c = page.selectComponent && page.selectComponent('#diceNav')
    if (!c || !c.link) return
    linked = true
    if (page._sky && !page._skyTop && wx.worklet) { const S = wx.worklet.shared; page._skyTop = S(y); page._skyGx = S(0); page._skyGy = S(0); page._skyBound = {} }   // 同 dice-cover.js：背景层关了它不建
    c.link({ host: page, top: page._skyTop })
  }
  /** 原来那个罗盘在哪，卡就从哪长出来 */
  function measure() {
    spot = { y: d().chrome.contentTop }
    page.createSelectorQuery().select('.fx-story__compass').boundingClientRect((r) => { if (!dead && r && r.height && r.top > 0 && Math.abs(r.top - spot.y) > 0.5) { spot = { y: r.top }; paint() } }).exec()
  }
  /** 展开着的时候正文从卡下面开始，不盖正在读的那几行 */
  const under = () => (mode === 'open' ? top() + D0 + GAP + height(W, where(d(), st, page._loc).s === 'noloc') + 3 : 0)
  function edges() { if (edge) put({ edge }) }
  /** 换地方。从正文里收回时记下滑到哪了：滑的时候不写数据 */
  function to(m) { if (mode === m) return; if (mode === 'end') from = y; mode = m; paint(); edges() }
  function open() { if (!st || mode !== 'dial') return; seen = true; y0 = y; touched = clock(); page.onDiceFeel({ detail: { name: 'tap' } }); to('open') }
  function shut() { if (mode !== 'open') return; to('dial') }
  const soft = (v) => { if (!d().reducedMotion) put({ soft: v }) }

  /** 空位在哪：没有就不落、不报错 */
  function find(cb) {
    if (asking) return
    asking = true
    const late = setTimeout(() => { asking = false }, 400); let told = false   // Skyline 里不在屏上的不回话
    const got = (r) => {
      if (told) return; told = true; clearTimeout(late); asking = false
      const a = r && r[0], b = r && r[1]
      if (dead || !a || !a.width || !(d().dice.gate)) return
      cb({ x: Math.round(a.left), y: Math.round(a.top * 10) / 10, s: b ? b.scrollTop || 0 : y, max: b && b.scrollHeight ? Math.max(0, b.scrollHeight - b.height) : 0 })
    }
    page.createSelectorQuery().select('#nextSeat').boundingClientRect().select('.chfull__scroll').fields({ rect: true, size: true, scrollOffset: true }).exec(got)
  }
  function land() {
    find((s) => {
      if (!st || mode === 'end' || landT) return
      seen = true; soft('transition:opacity .16s;opacity:0;')
      landT = setTimeout(() => { landT = 0; if (dead) return; if (!st || !d().dice.gate) { soft(''); return } find((q) => { seat = q; to('end') }); wakeT = setTimeout(() => { if (!dead) soft('transition:opacity .22s;') }, d().reducedMotion ? 0 : SET) }, d().reducedMotion ? 0 : FADE)
    })
  }
  const wake = () => { clearTimeout(wakeT); if (d().dice.soft) soft('') }
  function lift() { if (mode === 'end') { to('dial'); wake() } }

  /** 每 0.1 秒看一眼 */
  function tick() {
    if (dead || page._playDisposed || page._themeHidden) return
    const n = clock(), next = station(d())
    if (!same(next && next.nodeId, st && st.nodeId)) {
      if (st) { calm = n + 1700; back = false }
      if (mode !== 'dial') { if (mode === 'end') from = y; mode = 'dial'; wake(); edges() }
      st = next; seen = moved = false; at = n; free = 0; top0 = y; seat = null
      if (st && d().navMap && page.foldNavMap) page.foldNavMap()
    } else if (next) st = next
    paint()
    if (!st) return
    if (!d().dice.gate) lift()
    if (!calmNow() || n < calm) {
      free = 0; at = Math.max(at, n - 1200)
      if (mode === 'open') { if (clear(d())) touched = Math.max(touched, n - IDLE + 1500); else shut() }
      return
    }
    if (!free) free = n
    if (d().dice.gate && mode !== 'end' && n - tried > 500) { tried = n; land() }
    if (mode === 'end' && d().dice.gate && n - tried > 1000 && n - last > CALM) { tried = n; find((q) => { if (mode === 'end' && seat && Math.abs(q.y + q.s - seat.y - seat.s) > 1) { seat = q; paint() } }) }
    if (mode === 'open' && where(d(), st, page._loc).s !== 'near' && n - touched > IDLE) { shut(); return }
    if (seen || mode !== 'dial' || d().dice.gate) return
    if (!wrote()) { at = n; return }
    if (n - free < FREE) return
    if ((moved && n - last > CALM) || n - at > READ) open()
  }

  /** 到了、我到了：交给页面的 goStop；还没有它就走 story-stop 的那一条 */
  function here() {
    if (!st || going() === 'sent' || going() === 'wait') return false
    if (typeof page.goStop === 'function') return page.goStop(st.nodeId) === true
    const w = d().dice.way
    if (page._wayStopTap && w && w.stop && same(w.stop.id, st.nodeId)) page._wayStopTap('stop-arrive'); else page.onStoryDone()
    return true
  }
  function leave() {
    if (!st || !placed(st)) return
    const w = d().dice.way
    if (where(d(), st, page._loc).s === 'noloc') back = true
    if (page._wayStopTap && w && w.stop && same(w.stop.id, st.nodeId)) page._wayStopTap('stop-how'); else page.openNextStopNav()
    paint()
  }
  function act(type) {
    touched = clock()
    if (type === 'next-here') here()
    else if (type === 'next-go') leave()
    else if (type === 'next-dial') { if (mode === 'dial') open(); else page.openMapPopup() }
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
      if (mode === 'open' && Math.abs(y - y0) > SCROLL) shut()
      if (y > top0 + DOWN) moved = true
    },
    locate() { paint() },
    /** 页面量好的两头：展开着时上面让到卡底下 */
    edge(e) { edge = e; const t = st ? under() : 0; return t > e.top ? { top: t, bottom: e.bottom } : e },
    get mode() { return mode },
    free() { dead = true; clearInterval(timer); clearTimeout(landT); clearTimeout(wakeT); if (tap) page.onStoryTap = tap },
  }
}
module.exports = { create, station, where, clear, height, IDLE, READ }
