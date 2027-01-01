'use strict'
// 开了掷骰的主题读故事时多出来的那几件：支线那句飞回正文。分包到了就混进故事页（dice-run.js _diceGot），没开掷骰的不取、不混。
const { penX } = require('../components/q-story/engine/model.js')
const { cells, spend } = require('./ink.js')
const SIDE_TOP = 156      // 做完回来，这一块停在离顶多少（网页 kit/core.js done）
const SIDE_AT = 520 / 844  // 打开时，它前面那几行的底边放在哪
const PAD = 12            // 成品图里第一行字上面空着的（q-story/index.js over）

// 图从正文里那一张的位置长出来：横向、大小和竖向各一根弹簧（网页 base.html lightbox 的 spring2(230, 20)，竖向是 0.78 / 0.88 倍）
const grow = (px, py, dx, dy, s) => () => {
  'worklet'
  return { transform: 'translate(' + dx * (1 - px.value) + 'px,' + dy * (1 - py.value) + 'px) scale(' + (s + (1 - s) * px.value) + ')' }
}
const GROW_MS = 1100     // 弹簧停稳以后把绑定放开

const READ_AT = 0.38      // 正念的那一段停在屏幕高的几成（网页 base.html readAloud）
const FOLLOW_MS = 900     // 自己滚的这一下最多这么久，这期间的滚动不算玩家的
const HAND_MS = 3000      // 玩家滑过以后，至少停这么久、正念的那段又在眼前，才接着跟

// 章首第一段比后面的写得慢（网页 base.html openChapter：一倍速，超过 90 字 1.8 倍；后面的段按主题 1.4～2.4 倍，play-look.js _textFx 里已经除过）。
// 纸本的快慢是开方的，别的按倍数
const FIRST = { stardust: 1.6, paper: Math.sqrt(2.4), survival: 1.4, cyber: 1.8 }
const slowBy = (look, n) => (FIRST[look] || 1) / (n > 90 ? (look === 'paper' ? Math.sqrt(1.8) : 1.8) : 1)
const POLL_MS = 60, NO_TITLE_MS = 420
const LAND_MS = 3000      // 落地以后这么久里整章又铺一遍，正在出的字接着出，不一下子变成写好的
const NEXT_MS = 120       // 一段写完，隔一下再写下一段
const WATCH_MS = 1000     // Skyline 多久看一次有没有该出没出的段

// 退出页面时回收这一次的弹簧和等待中的回调。临时隐藏不调用。
function dropHero(page) {
  const h = page._heroAt
  if (!h) return
  page._heroAt = null
  clearTimeout(h.open); clearTimeout(h.end)
  if (h.clear) h.clear()
}

const methods = {
  _inkPause() {
    if (this._inkT) { clearInterval(this._inkT); this._inkT = 0; this._inkIdle = true }
    clearInterval(this._firstT); this._firstT = 0
  },
  _inkResume() {
    if (this._themeHidden || this._playDisposed || this._playLeft || !this.data.chapterFull || this.data.chapterGate?.show) return
    if (this._firstWait && !this._firstT) this._firstGo(this._firstText)
    if (this._inkIdle) this._inkWatch()
  },
  _readingOff() {
    this._inkPause()
    this._inkIdle = this._firstWait = false
    clearTimeout(this._penT); clearTimeout(this._narrOnT)
    if (this._inkTimers) { this._inkTimers.forEach(clearTimeout); this._inkTimers.clear() }
    dropHero(this)
  },
  /* ---------- 出字 ---------- */
  /** 新开一章、重进：第一段也按主题出字，不直接是写好的。r = 这一段原来的动效 */
  _firstFx(fx, item, i) {
    const w = this._landWait, was = this._landed
    if (w && item.kind === 'stopdone' && String(item.nodeId) === w.id) w.at = i
    if (w && w.at >= 0 && i > w.at) { const r = this._ink(fx.call(this, item, i), item); delete r.in; if (r.fx) w.fx[item.text] = r; return Object.assign({}, r, { in: false }) }
    if (was && was.fx[item.text] && Date.now() - was.t < LAND_MS) { fx.call(this, item, i); return was.fx[item.text] }
    const d = this.data, fresh = !this._chapterReadCursor && (!d.chapterFull || this._shownChapterId !== String((d.chapter || {}).id))
    if (!d.dice.on || !item.routeAfter || !fresh || d.reducedMotion) return this._ink(fx.call(this, item, i), item)
    const own = this._isTyped; this._isTyped = () => false   // 这一局打出过也再出一次
    let r; try { r = fx.call(this, item, i) } finally { this._isTyped = own }
    if (!r.chars) return r
    const k = slowBy(d.dice.look, Array.from(item.text).length)
    r.chars.forEach((c) => { c.i = +(c.i * k).toFixed(2); c.w = +(c.w * k).toFixed(1) })
    if (r.mist) r.mist = Math.round((r.mist - 500) * k + 500)
    this._firstGo(item.text)
    return Object.assign(this._ink(r, item), { in: false })
  },
  /** 换成一格一格的（ink.js）。作者自己挑了动效的照旧。Skyline 上原来一铺好就是写好的，这里改成滑到了才写 */
  _ink(r, item) {
    const d = this.data
    if (!d.dice.on || !r.chars || (this._look || {}).textFx) return r
    if (d.reducedMotion) { delete r.chars; return r }   // 直接就是一整段
    const list = cells(r, item.text, d.dice.look, d.mk)
    if (!list) { if (this._sky) delete r.chars; return r }
    Object.assign(r, { chars: list, ink: d.dice.look })
    if (this._sky && !item.in) { r.in = false; this._inkWatch() }
    return r
  },
  /** 这一段开始写了：写完换回一整段系统的字 */
  _inkDone(i, p) {
    if (!p.ink || !p.chars) return
    if (this._playLeft || this._playDisposed) return
    const timers = this._inkTimers || (this._inkTimers = new Set()), text = p.text
    const timer = setTimeout(() => { timers.delete(timer); this._inkPlain([i], text) }, spend(p, this.data.mk))
    timers.add(timer)
  },
  _inkPlain(list, text) {
    if (this._playDisposed) return
    const L = this.data.chapterParas || [], patch = {}
    list.forEach((i) => {
      const p = L[i], at = 'chapterParas[' + i + '].'
      if (!p || !p.chars || !p.ink || (text !== undefined && p.text !== text)) return
      patch[at + 'chars'] = null
      const back = this._landed && this._landed.fx; if (back && back[p.text]) back[p.text] = { fx: p.fx, ink: p.ink }   // 从题里回来又铺一遍：写完的就是整段，不再换回一格一格
      if (p.drop) patch[at + 'drop'] = ''   // 逐字出的段没有首字下沉，写完了也别忽然变出来
      if (!p.in) { patch[at + 'in'] = true; if (p.typedKey) this._markTyped(p.typedKey) }
    })
    if (Object.keys(patch).length) this.setData(patch)
  },
  /** Skyline 的观察器会漏报（story-sky.js 的 z29、z32）：在屏上两秒还没轮到它写、也没有笔在写，就直接给出整段。宁可不演，不能空着 */
  _inkWatch() {
    if (this._inkT) return
    this._inkIdle = !!this._themeHidden
    if (this._inkIdle) return
    const age = {}; let blind = 0
    this._inkT = setInterval(() => {
      const d = this.data, L = d.chapterParas || [], left = L.map((p, i) => i).filter((i) => L[i].ink && L[i].chars && !L[i].in)
      if (this._playDisposed || !left.length) { clearInterval(this._inkT); this._inkT = 0; return }
      if (!d.chapterFull || d.chapterGate?.show) return this._inkPause()
      if (this._firstWait || this._landWait || d.chEnter || Date.now() < (this._penFree || 0)) return
      const seen = this._skySeen || {}, on = left.filter((i) => seen['chapter-block-' + L[i].i])
      blind = Object.keys(seen).length ? 0 : blind + 1
      // 还有字，但全在屏外。等观察器或滑停补量再启动，观察器完全漏报时保留三秒兜底。
      if (!blind && !on.length) { clearInterval(this._inkT); this._inkT = 0; this._inkIdle = true; return }
      const late = blind > 2 ? left : on.filter((i) => (age[L[i].i] = (age[L[i].i] || 0) + 1) > 2)
      if (late.length) this._inkPlain(late)
    }, WATCH_MS)
  },
  /** 等章名出来的那一刻一起开始（网页 openChapter）。封面还盖着就接着等；这一次没有章名入场，稍停就出，不能一直空着 */
  _firstGo(text) {
    clearInterval(this._firstT)
    let still = 0
    this._firstWait = true
    this._firstText = text
    if (this._themeHidden) { this._firstT = 0; return }
    this._firstT = setInterval(() => {
      const d = this.data
      if (this._playDisposed) { clearInterval(this._firstT); return }
      if (!d.chapterFull || d.chapterGate?.show) return this._inkPause()
      if (this._chEnterPending || d.chEnter === 'hold' || d.chEnter === 'arm') { still = 0; return }
      if (!d.chEnter && (still += POLL_MS) < NO_TITLE_MS) return
      clearInterval(this._firstT); this._firstT = 0; this._firstWait = false; this._firstText = null
      const i = d.chapterParas.findIndex((p) => p.routeAfter && p.text === text), p = d.chapterParas[i]
      if (!p || p.in) return
      this._penBusy(p, i, [], {}); if (p.typedKey) this._markTyped(p.typedKey)
      this.setData({ ['chapterParas[' + i + '].in']: true })
    }, POLL_MS)
  },
  /* ---------- 从题里回来 ---------- */
  /** 读回复的时候故事已经铺在底下：这一站后面的几段先不出字，地图卡也先占着位置 */
  _landHold(id) { if (this.data.dice.on && !this.data.reducedMotion) this._landWait = { id: String(id), at: -1, fx: {} } },
  /** 点了「继续」：成品图起飞，下面几段从这一刻开始出 */
  _landGo() {
    const w = this._landWait
    if (!w) return
    this._landWait = null; this._landed = { t: Date.now(), fx: w.fx }
    if (this._dice) this._dice.paint()
    if (this._dicePet) this._dicePet.landed()
    this._settleStory()
    if (this._sky && w.at >= 0) setTimeout(() => {   // Skyline 不在屏的行量不到，不能一直空着
      const up = {}; (this.data.chapterParas || []).forEach((p, i) => { if (i > w.at && !p.in) { up['chapterParas[' + i + '].in'] = true; this._inkDone(i, p) } })
      if (!this._playDisposed && Object.keys(up).length) this.setData(up)
    }, 400)
  },
  /** 章首第一段等章名；纸本一支笔：正写着的写完了，才轮到下一段。true = 这一段先等着 */
  _penBusy(p, i, list, box) {
    if (p.routeAfter && this._firstWait) return true
    if (this._landWait && this._landWait.at >= 0 && i > this._landWait.at) return true
    if (this.data.dice.look !== 'paper' || p.kind !== 'text' || !p.fx || this.data.readSkip || this.data.reducedMotion) { this._inkDone(i, p); return false }
    const t = Date.now(), at = list[this._penAt], away = at && (at.bottom <= box.top || at.top >= box.bottom)   // 正写的那段已经滑出去了，不等它
    if (this._penAt !== i && t < (this._penFree || 0) && !away) {
      clearTimeout(this._penT)
      this._penT = setTimeout(() => { this._penT = 0; if (!this._playDisposed) this._settleStory() }, this._penFree - t + 10)
      return true
    }
    const c = p.chars && p.chars[p.chars.length - 1]
    this._penAt = i; this._penFree = t + (c ? c.i * 46 + c.w : 500) + NEXT_MS
    this._inkDone(i, p)
    return false
  },
  /** 点了一下：等着的也都出来 */
  _penSkip() { clearTimeout(this._penT); this._penT = 0; this._penFree = 0; this._settleStory() },

  /* ---------- 听读 ---------- */
  /** 念到这一段了：页面跟过去。玩家自己滑过就先不跟 */
  _narrFollow(key) {
    const i = (this.data.chapterParas || []).findIndex((p) => p.voiceKey === key)
    if (i < 0) return
    const hand = this._handAt || 0
    if (hand && Date.now() - hand < HAND_MS) return
    this._readTo(i, hand ? i : -1)
  },
  /** 屏上的念完了：后面还有没念过的，跟到下一段，它露出来就接着念。没做完的站后面的正文本来就没铺，不会越过去 */
  _narrOn(key) {
    const L = this.data.chapterParas || [], sn = this._storyNarration, from = L.findIndex((p) => p.voiceKey === key)
    if (this._playDisposed || from < 0 || !sn || !sn.isOn() || sn.held()) return
    if (this._handAt && Date.now() - this._handAt < HAND_MS) { clearTimeout(this._narrOnT); this._narrOnT = setTimeout(() => this._narrOn(key), HAND_MS); return }   // 手刚动过：等它停一会儿
    const i = L.findIndex((p, k) => k > from && p.narrationVoice && !sn.seen(p.voiceKey))
    if (i >= 0) this._readTo(i, this._handAt ? from : -1, () => this._settleStory())
  },
  /** 滚到第 i 段。look ≥ 0：玩家滑过，第 look 段还在眼前才滚 */
  _readTo(i, look, then) {
    const d = this.data, p = d.chapterParas[i]
    if (!d.chapterFull || d.dice.lock || (d.playKit || {}).quiz === 'on' || (d.chapterGate || {}).show || d.chEnter || this._chfullCovered()) return
    const idOf = (q) => (q.nodeId ? 'chapter-game-' + q.nodeId : 'chapter-block-' + q.i), id = idOf(p), eye = idOf(d.chapterParas[look < 0 ? i : look])
    const mark = (to, gap) => { this._handAt = 0; this._following = true; this._followAt = Date.now(); this._followTo = to; this._followGap = gap || 0; if (then) setTimeout(then, FOLLOW_MS) }
    if (this._sky && !(this._skySeen || {})[id]) {   // Skyline 不在屏的段量不到：露出它前面一段，它自然在下面
      if (look >= 0) return
      mark(); this.setData({ chapterGameAnchor: idOf(d.chapterParas[Math.max(0, i - 1)]) })
      return
    }
    this.createSelectorQuery().select('.chfull__scroll').fields({ node: true, rect: true, size: true, scrollOffset: true }).select('#' + id).boundingClientRect().select('#' + eye).boundingClientRect().exec((res) => {
      const box = res && res[0], at = res && res[1], on = res && res[2]
      if (this._playDisposed || !box || !at || !box.node || !box.node.scrollTo || (look >= 0 && !(on && on.bottom > box.top + 80 && on.top < box.top + box.height - 40))) return
      const top = Math.max(0, Math.round(box.scrollTop + at.top - box.top - box.height * READ_AT))
      mark(top, Math.abs(top - box.scrollTop))
      this._trace342?.('read', i)
      if (Math.abs(top - box.scrollTop) > 2) this._storyTo(box.node, { top, animated: !this.data.reducedMotion })
    })
  },
  /** 正文滚了。不是自己滚的，就是玩家的手 */
  _narrHand() {
    const t = Date.now(), gap = this._followTo == null ? Infinity : Math.abs(this._storyTop - this._followTo), near = gap < this._followGap   // 滚得慢的机器：还在往要去的地方走，也是自己滚的
    this._followGap = gap
    if (this._following && (near || t - this._followAt < FOLLOW_MS) && !(this._storyTouchAt > this._followAt)) return
    this._following = false; this._handAt = t
  },
  /** Skyline 没有 this.animate，点开大图这一段走 worklet。true = 接走了；别的机器、减弱动态照原来的 */
  _heroGrow(from) {
    if (this.renderer !== 'skyline' || !wx.worklet || !this.applyAnimatedStyle || this.data.reducedMotion || !from || !from.width || !wx.worklet.spring) return false
    if (this._playLeft || this._playDisposed) return false
    dropHero(this)
    const mine = this._heroAt = {}, open = () => { if (this._heroAt === mine && !this._playDisposed && this.data.heroBox.show && !this.data.heroBox.on) this.setData({ 'heroBox.on': true }) }
    mine.open = setTimeout(open, 300)   // 量不到、绑不上，图也要出来
    wx.createSelectorQuery().select('.lbx__img').boundingClientRect().exec((res) => {
      const to = res && res[0], W = wx.worklet
      if (this._heroAt !== mine || this._playDisposed || !this.data.heroBox.show || this.data.heroBox.on) return
      if (!to || !to.width) { open(); return }
      const px = W.shared(0), py = W.shared(0)
      const up = grow(px, py, from.left + from.width / 2 - (to.left + to.width / 2), from.top + from.height / 2 - (to.top + to.height / 2), from.width / to.width)
      this.applyAnimatedStyle('.lbx__img', up, { immediate: true }, (r) => {
        mine.clear = () => {
          if (W.cancelAnimation) try { W.cancelAnimation(px); W.cancelAnimation(py) } catch (e) { /* 页面已卸载 */ }
          if (r && r.styleId != null && this.clearAnimatedStyle) try { this.clearAnimatedStyle('.lbx__img', [r.styleId], () => {}) } catch (e) { /* 已经关掉了 */ }
        }
        if (this._heroAt !== mine || this._playDisposed || !this.data.heroBox.show) { mine.clear(); return }
        open(); px.value = W.spring(1, { stiffness: 230, damping: 20, mass: 1 }); py.value = W.spring(1, { stiffness: 179.4, damping: 17.6, mass: 1 })
        mine.end = setTimeout(() => { if (this._heroAt === mine) dropHero(this) }, GROW_MS)
      })
    })
    return true
  },
  /** 打开支线的题：那几行的最后一行停到屏高的 520/844（网页 run.js at()），再量它们在哪、多大的字。量不到给空的，外壳不演过场 */
  _sideFrom(cb) {
    const c = this.selectComponent('#diceSide'), H = (wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()).windowHeight
    let told = false
    const end = (list) => { if (!told) { told = true; clearTimeout(late); cb(list) } }, late = setTimeout(() => end([]), 400)
    if (!c || !c.lines) { end([]); return }
    const give = () => c.lines().then((L) => { const d = this.data.dice; end(L.filter((q) => q.y < H && q.y + q.h > 0).map((q) => (d.look === 'paper' && d.kai ? Object.assign(q, { f: `${q.weight} ${q.z}px ${d.kai}` }) : q))) })
    c.lines().then((L) => {
      if (!L.length) { end([]); return }
      const last = L[L.length - 1], far = last.y + last.h - H * SIDE_AT
      this.createSelectorQuery().select('.chfull__scroll').fields({ node: true, scrollOffset: true }).exec((res) => {
        const box = res && res[0]
        if (!box || !box.node || !box.node.scrollTo) { give(); return }
        this._storyTo(box.node, { top: Math.max(0, Math.round(box.scrollTop + far)), animated: false })   // 不用滚也叫一次：正在滑的停下来
        setTimeout(give, 60)
      })
    })
  },
  /** 支线那句写好了，题还盖着：把故事停到那一块，量出那句在哪，外壳照着飞。量不到就不给，外壳用自己的老位置 */
  _sideHome(said, cb, again) {
    const c = this.selectComponent('#diceSide'), W = (wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()).windowWidth
    if (!c || !c.where) return
    c.where().then((r) => {
      if (this._playDisposed) return
      if (!r) { if (!(again > 4)) setTimeout(() => this._sideHome(said, cb, (again || 0) + 1), 120); return }   // 服务器那份还没铺进来
      const give = (dy) => cb({ x: r.x - ((said && said[0] && said[0].x) || penX(W)), y: r.y - dy - PAD, w: W })
      const far = r.top - Math.max(SIDE_TOP, ((this.data.chrome || {}).contentTop || 0) + 24)
      this.createSelectorQuery().select('.chfull__scroll').fields({ node: true, scrollOffset: true }).exec((res) => {
        const box = res && res[0]
        if (!box || !box.node || !box.node.scrollTo || Math.abs(far) < 2 || again === 9) { give(0); return }
        this._storyTo(box.node, { top: Math.max(0, Math.round(box.scrollTop + far)), animated: false })
        setTimeout(() => this._sideHome(said, cb, 9), 60)   // 到底了滚不够，或者这台手机这时不肯滚：按实际停下的地方再量一次
      })
    })
  },
}

/** 混进故事页。显字那一处要包住原来的，别的直接加 */
function into(page) {
  const fx = page._textFx
  Object.assign(page, methods)
  if (fx) page._textFx = function (item, i) { return methods._firstFx.call(this, fx, item, i) }
}

module.exports = Object.assign({ into }, methods)
