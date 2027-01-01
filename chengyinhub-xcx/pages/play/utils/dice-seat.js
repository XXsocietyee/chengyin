'use strict'
// 一站只有一个入口：正文最后一句后面那一格空位（#nextSeat）。罗盘卡（dice-next.js）落在里面；它出不来的站，空位里自己放一张。两张都叫 goStop。
// 只有 dice.on 时才写，没开掷骰的不会走到这里。和罗盘卡约好的几样在 data.dice：
//   seat   { id, name, h 多高, see 看不看得见, own 自己放那一张, map 有坐标, addr }   null = 没有下一站
//   gate   空位整格在屏上、这一章的字也写完了        seatH  卡多高，罗盘卡写
//   going  { id, state }：sent 刚点、wait 0.6 秒还没回、late 8 秒没回或者没发出去；null 没在等      beat 三个点亮到第几个
const { untilLeft } = require('./play-boot.js')
const { active, usedPress } = require('./dice-lead.js')
const { station } = require('./dice-next.js')
const { PENDING_KINDS } = require('./story-tap.js')
const { FADE_RPX } = require('./kit-aim.js')
const H = 88, OWN = 196        // 卡没量出来以前；自己放的那一张带两颗按钮，换成罗盘卡时按它占过的高留着
const LOOK = 100, WAIT = 600, LATE = 8000, REST = 3   // 隔这么久看一眼；连着几眼什么都没在路上，就是被拦下了
const BEAT = 320
const JOIN = 1500             // 新章接进来最多要这么久
const str = (v) => (v == null ? '' : String(v))
const same = (a, b) => a != null && b != null && String(a) === String(b)
const placed = (n) => !!(Number(n.lat) && Number(n.lng))

/** 接下来去哪一站。branch 分支路线，往哪走只有服务器知道。laid：刚做完、服务器还没回话的那一站，nextNode 还停在它上面，往后找一站 */
function nextStop(d, laid, branch) {
  const next = d.nextNode, ch = d.chapter || {}, nodes = d.nodes || [], last = (d.chapterParas || []).filter((p) => !p.seat).pop()
  if (!next || d.allDone || d.isPreview || d.isMock || ch.ending || ch.opening || !last) return null
  const i = nodes.findIndex((n) => same(n.nodeId, next.nodeId)), to = laid && same(laid, next.nodeId) || nodes[i] && nodes[i].done && !branch ? nodes.slice(i + 1).find((n) => !n.done) : nodes[i]
  if (!to || to.done || !to.name) return null
  return PENDING_KINDS.includes(last.kind) && !last.done && !(last.kind === 'game' && same(last.nodeId, to.nodeId)) ? null : to   // 正文停在这一站自己那一块，也从空位进
}
/** 空位只增不减：正文没接长以前，矮了、没有下一站了都照原来的高占着，只是看不见。正文停在最底下时突然变矮，真机会卡死 */
function lay(was, to, want, sign) {
  const old = was && was.sign === sign ? was : null, own = old && old.own && !(to && to.own) ? OWN : 0
  if (to) return Object.assign({}, to, { see: true, sign, h: Math.max(want, own, old ? old.h : 0) })
  return old ? Object.assign({}, old, { see: false, own: false, h: Math.max(old.h, own) }) : null
}

const methods = {
  // 与故事页两处 cy-toast 的 ms 一致。到时只唤醒被挡住的换章。
  _holdBadgeNext() {
    if (!active(this.data) || this._playDisposed) return
    clearTimeout(this._badgeNextTimer)
    this.setData({ badgeNextHeld: true })
    this._badgeNextTimer = setTimeout(() => {
      if (!this._playDisposed) this.setData({ badgeNextHeld: false }, () => { this._resumeChapter(); if (this._resumeStoryMoments) this._resumeStoryMoments(); if (this._seatRevealPending && this._seatReveal) this._seatReveal() })
    }, 2200)
  },
  /* ---------- 空位 ---------- */
  _seatLay() {
    const d = this.data, x = d.dice
    if (!x || !x.on || this._playDisposed) return
    if (this._going?.state === 'late') this._goLook(this._going)
    const laid = (this._quizLaid || {}).id; let to = this._chapterTrailNext || this._chapterReadCursor ? null : nextStop(d, laid, (this._routeState || {}).routeMode === 'BRANCH_GRAPH')
    // 下一站在下一章、新章还没接进来：罗盘卡这时出不来，自己那张先别急着放，不然闪一下就换掉。真接不进来的，过一会儿照放
    const ch = (d.chapter || {}).id, far = to && to.chapterId != null && ch != null && !same(to.chapterId, ch) ? [ch, to.nodeId].join('|') : ''
    if (this._seatFar !== far) { this._seatFar = far; this._seatFarAt = Date.now() }
    const left = far ? this._seatFarAt + JOIN - Date.now() : 0
    if (left > 0) { clearTimeout(this._seatW); this._seatW = setTimeout(() => this._seatLay(), left + 10); to = null }
    const sign = [(d.chapter || {}).id, (d.chapterPrior || []).length, (d.chapterParas || []).filter((p) => !p.seat).length].join()
    const mine = to && { id: to.nodeId, name: String(to.name), addr: String(to.address || ''), map: placed(to), own: !x.seatH || !station(Object.assign({}, d, { nextNode: to })) }
    if (mine && active(d)) {
      mine.addr = ''
      mine.map = false
      if (far || to.locked || !same(to.nodeId, (d.nextNode || {}).nodeId)) mine.name = '继续'
    }
    const seat = lay(x.seat, mine, x.seatH || H, sign)
    if (active(d) && x.seat && seat && x.seat.sign !== seat.sign) this._seatOff()
    if (active(d) && this._leadLay) this._leadLay(seat)
    else this._diceSet({ seat })
    if (!seat) { this._seatOff(left > 0); return }
    if (active(d) && seat.see) {
      const prev = this._seatLastId
      this._seatLastId = seat.id
      if (prev != null && !same(prev, seat.id)) this._seatReveal(seat)
    }
    if (!this._seatIO && typeof this.createIntersectionObserver === 'function') {
      const io = this._seatIO = this.createIntersectionObserver({ thresholds: [0, 0.5, 0.99, 1] })
      io.relativeToViewport().observe('#nextSeat', untilLeft(this, (r) => { if (this._seatIO !== io) return; this._seatSaw = !!r && r.intersectionRatio >= (this._seatIn ? 0.6 : 0.99); this._seatSee() }))
    }
    this._seatGate()
  },
  /** 落卡时正文先藏成透明，手机就报空位不在屏上：那时候说的不在不算，字回来以后再认。认了会把卡收回去、放出字，又报在，一直绕圈（12-24 真机） */
  _seatSee() {
    clearTimeout(this._seatS)
    if (this._playDisposed || !this._seatIO) return
    if (!this._seatSaw && this._seatIn && /opacity:0/.test(this.data.dice.soft || '')) { this._seatS = setTimeout(() => this._seatSee(), 500); return }
    this._seatIn = this._seatSaw; this._seatGate()
  },
  /** 整格在屏上、服务器认的下一站就是它、字也都写完了，罗盘卡才好落进来 */
  _seatGate() {
    clearTimeout(this._seatT)
    const d = this.data, x = d.dice, s = x && x.seat, last = (d.chapterParas || []).filter((p) => !p.seat).pop() || {}
    if (!x || !x.on || this._playDisposed) return
    const near = !!(this._seatIn && s && s.see && same((d.nextNode || {}).nodeId, s.id))
    const wrote = !this._landWait && !(d.chapterParas.length > d.paraLimit) && last.in !== false && Date.now() >= (this._penFree || 0)
    const key = near ? [s.id, s.sign].join('|') : '', open = near && (wrote || this._seatOpen === key)   // 放行过就不再收：还在原地，字又写了一句，卡别跟着收了又落
    this._seatOpen = open ? key : ''
    this._diceSet({ gate: open })
    if (near && !open) this._seatT = setTimeout(() => this._seatGate(), LOOK)
  },
  /** 做完一站回到故事：徽章收完后平滑滚一次，让下一站卡连「已到达」都在屏内；手指正按着或已滚走就不抢；卡比可视区高时先保证「已到达」可见。 */
  _seatReveal(seatArg, force) {
    clearTimeout(this._seatRevealT)
    this._seatRevealT = null
    const d = this.data, x = d.dice, seat = seatArg || (x && x.seat)
    if (this._playDisposed || d.carol || !d.chapterFull || !d.modern || !x || !x.on || x.scene !== 'story' || d.diceReview || this._chapterReadCursor) return
    if (!seat || !seat.see || seat.id == null || typeof this.createSelectorQuery !== 'function') return
    const key = [String((d.chapter || {}).id || ''), String(seat.id)].join('|')
    if (!force && this._seatRevealedKey === key) return
    if (this._stampFly || d.badgeNextHeld) { this._seatRevealPending = key; return }
    if (this._seatRevealPending === key) this._seatRevealPending = ''
    if (this._storyTouching) return
    const touch0 = this._storyTouchAt || 0
    const wait = d.reducedMotion ? 0 : 80
    this._seatRevealT = setTimeout(() => {
      this._seatRevealT = null
      const now = this.data, nd = now.dice
      if (this._playDisposed || now.carol || !now.chapterFull || !now.modern || !nd || !nd.on || nd.scene !== 'story' || this._stampFly || now.badgeNextHeld) return
      if (this._storyTouching || (this._storyTouchAt || 0) > touch0) return
      let rpx = 0.5
      try { const w = (typeof wx !== 'undefined' && wx && (wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync())).windowWidth; if (w > 0) rpx = w / 750 } catch (_) { /* 按 375 宽 */ }
      this.createSelectorQuery()
        .select('.chfull__scroll').fields({ node: true, rect: true, size: true, scrollOffset: true })
        .select('#nextSeat').boundingClientRect()
        .select('#dc-' + seat.id + ' .dc-action').boundingClientRect()
        .exec((res) => {
          if (this._playDisposed || this.data.carol || this._stampFly || this.data.badgeNextHeld || this._storyTouching || (this._storyTouchAt || 0) > touch0) return
          const box = res && res[0], seatRect = res && res[1], btnRect = res && res[2]
          if (!box || !box.node || typeof box.node.scrollTo !== 'function' || !(box.height > 0)) return
          if (!seatRect || !(seatRect.bottom > seatRect.top)) return
          const top0 = box.top || 0
          const cardTop = seatRect.top - top0, cardBottom = seatRect.bottom - top0
          const edgeBottom = Number(((this.data.dice || {}).edge || {}).bottom) || 0
          const clear = Math.max(edgeBottom + 44, FADE_RPX * rpx) + 8
          const viewBottom = box.height - clear
          const fits = (cardBottom - cardTop) <= viewBottom
          const hasBtn = btnRect && btnRect.bottom > btnRect.top
          const wantBottom = !fits && hasBtn ? (btnRect.bottom - top0) : (hasBtn ? Math.max(cardBottom, btnRect.bottom - top0) : cardBottom)
          let delta = 0
          if (wantBottom > viewBottom) delta = Math.ceil(wantBottom - viewBottom)
          else if (cardTop < 0) delta = Math.floor(cardTop)
          this._seatRevealedKey = key
          if (!delta) return
          const from = box.scrollTop < 1 && this._storyTop > 0 ? this._storyTop : (box.scrollTop || 0)
          const opt = { top: Math.max(0, Math.round(from + delta)), animated: !this.data.reducedMotion }
          if (this._storyTo) this._storyTo(box.node, opt); else { this._q332?.('scrollTo','dice-seat',opt.top); box.node.scrollTo(opt) }
        })
    }, wait)
  },
  _seatOff(keepWait) {
    if (this._seatT) clearTimeout(this._seatT)
    if (this._seatS) clearTimeout(this._seatS)
    if (this._seatRevealT) { clearTimeout(this._seatRevealT); this._seatRevealT = null }
    this._seatRevealPending = ''
    this._seatRevealedKey = ''
    if (!keepWait && this._seatW) { clearTimeout(this._seatW); this._seatW = null }
    if (this._seatIO) { try { this._seatIO.disconnect() } catch (e) { /* 已经断开 */ } }
    this._seatIO = null; this._seatIn = false; this._seatOpen = ''
    this._diceSet({ gate: false })
  },
  _seatGo(e) {
    if (usedPress(this, e)) return
    const d = this.data, s = d.dice.seat
    if (!active(d)) { if (s) this.goStop(s.id); return }
    const { nodeid, ch } = ((e || {}).currentTarget || {}).dataset || {}
    if (this._playDisposed || !same(ch, (d.chapter || {}).id) || !same(nodeid, (d.nextNode || {}).nodeId) || this._chapterReadCursor || this._chapterTrailNext || this._themeHidden) return
    const n = (d.nodes || []).find(x => same(x.nodeId, nodeid))
    if (!n || n.done || n.locked || n.skipped || n.completionMode === 'SKIPPED') return
    // 入屏时对白已经存档。点站卡直接落袋，不能让旧消息盖住题面或接走下一次点按。
    if (d.storyCue?.kind === 'notice') {
      clearTimeout(this._cueTimer)
      this.setData({ storyCue: null })
      this.setData(require('./cast-play.js').badgePatch(d, this._castBadge()))
    }
    if (!d.dice.on) {
      if (this._isStoryGame(n)) return this.startStoryGame(e)
      if (same((this._arriveTarget() || {}).nodeId, nodeid)) this.onArriveTap()
      return
    }
    if (s && s.see && same(s.id, nodeid)) this.goStop(s.id)
    else if ((d.chapterParas || []).some(p => p.kind === 'game' && same(p.nodeId, nodeid))) this.startStoryGame(e)
  },
  /** 手机上手指到了外面这一层就不往里走，罗盘和空位里那张卡都收不到（12-24 真机）：点在哪替它说。卡自己收到了的，这里不会再来 */
  _seatTap(e, act = 'hit') {
    const nav = ((e && e.currentTarget || {}).dataset || {}).card, c = (nav || this.data.dice.inn) && this.selectComponent('#' + (nav || 'nextCard')), t = (e && (e.changedTouches || e.touches) || [])[0] || (e && e.detail) || {}
    if (c && c[act]) c[act](t.clientX != null ? t.clientX : t.x, t.clientY != null ? t.clientY : t.y)
  },
  /** 只打开地图带路 */
  _seatNav() {
    const s = this.data.dice.seat, n = s && (this.data.nodes || []).find((x) => same(x.nodeId, s.id))
    if (n && placed(n)) wx.openLocation({ latitude: Number(n.lat), longitude: Number(n.lng), name: n.name || '', address: n.address || '', scale: 17 })
  },

  /* ---------- 点了「到了」 ---------- */
  /** 卡上「到了」「我到了」都叫它。定位和距离还是 _startAsk 那一道关，过了直接开题。true = 接住了；正在进的时候再叫是 false */
  goStop(nodeId) {
    if (this._going) this._goLook(this._going)   // 上一次已经进去了、做完了的，先收掉
    const d = this.data, id = str(nodeId), now = this._going, n = (d.nodes || []).find((x) => same(x.nodeId, id))
    if (!d.dice || !d.dice.on || this._playDisposed || now && now.state !== 'late' && (d.dice.going || this._goAsking()) || !n || n.done || (this._quizLaid || {}).id === id) return false
    const acts = this._acts || {}, g = this._going = { id, at: Date.now(), state: '', ran: false, rest: 0, old: [acts['task' + id], acts.arrive] }
    g.arrival = d.modern && active(d) && (d.dice.cards || {})[id]?.place
    if (this._goT) clearInterval(this._goT)
    this._goSay(g, 'sent')
    this._goT = setInterval(() => this._goLook(g), LOOK)
    this._goRun(g)
    return true
  },
  _goSay(g, state) {
    if (g.state !== state) { g.state = state; this._diceSet({ going: { id: g.id, state } }) }
    if (state === 'wait' && !this.data.reducedMotion) this._diceSet({ beat: Math.floor((Date.now() - g.at) / BEAT) % 3 })
  },
  /** 走原来章末那一下的路。上一站服务器还没回话的，等它回来 */
  _goRun(g) {
    if (g.ran || !same((this.data.nextNode || {}).nodeId, g.id)) return
    g.ran = true
    // 没走成：说「再试一次」，不再自己重来；再点是新的一次
    const fail = () => {
      if (this._going !== g || this._playDisposed) return
      g.fell = true
      this._goLook(g)
    }
    try { Promise.resolve(this.continueChapterStory()).catch(fail) } catch (e) { fail() }
  },
  _goLook(g) {
    if (this._going !== g) return
    const d = this.data, a = d.advancedPlay || {}, acts = this._acts || {}
    if (this._playDisposed || this._themeHidden || !d.dice.on || a.show && same((a.node || {}).nodeId, g.id) || d.screen === 'gamePlay' || (d.nodes || []).some((n) => n.done && same(n.nodeId, g.id))) { this._goEnd(); return }
    // 已提示重试：不轮询。迟到的回执由重新铺站或题面挂载收尾。
    if (g.state === 'late') {
      if (this._goT) { clearInterval(this._goT); this._goT = 0 }
      return
    }
    if (g.fell) {
      if (g.arrival && Date.now() - g.at < WAIT) return
      if (this._goT) { clearInterval(this._goT); this._goT = 0 }
      this._goSay(g, 'late')
      return
    }
    if (this._goAsking()) { g.asked = true; if (d.dice.going) this._diceSet({ going: null }); return }   // 正问着玩家：不是在等服务器
    this._goRun(g)
    const mine = [['task' + g.id, 0], ['arrive', 1]].map(([k, i]) => (acts[k] && acts[k] !== g.old[i] ? { k, a: acts[k] } : null)).filter(Boolean)
    const lost = mine.some(({ k, a: j }) => j.over && (d.act || {})[k] === 'again')
    const busy = !g.ran || mine.some(({ a: j }) => !j.over) || this._chapterContinuing || this._arrivalWriteInFlight || this._locationRequesting || this._fixing || this._startCmd === g.id
    if (g.asked && busy) { g.asked = false; g.at = Date.now(); g.state = ''; this._goSay(g, 'sent') }   // 问完了，接着等
    const t = Date.now() - g.at
    // 到站重试先让玩家看见等待。断网标记可能晚于重连，仍在途时不能据此放开连点。
    if (g.arrival && !g.asked && t < WAIT) return
    if (!g.asked && (t >= LATE || (lost || d.netOff) && (!g.arrival || !busy))) { this._goSay(g, 'late'); return }
    if (busy) g.rest = 0; else if ((g.rest += 1) >= REST) { this._goEnd(); return }   // 被拦下、说过原因了
    if (!g.asked && t >= WAIT) this._goSay(g, 'wait')
  },
  _goAsking() { const c = this.selectComponent && this.selectComponent('#cy-modal-host'); return !!(c && c.data && c.data.show || this.data.startModeSheetShow) },
  _goEnd() { if (this._goT) clearInterval(this._goT); this._goT = 0; this._going = null; if (this.data.dice && this.data.dice.on) this._diceSet({ going: null }) },
  /** 等着的时候按钮自己会说，别处不再弹一句 */
  _goMute(nodeId) { return !!this._going && this._going.id === str(nodeId) },
}

module.exports = { methods, nextStop, lay }
