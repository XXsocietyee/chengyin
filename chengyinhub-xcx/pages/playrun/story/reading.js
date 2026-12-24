'use strict'
// 开了掷骰的主题读故事时多出来的那几件：支线那句飞回正文。分包到了就混进故事页（dice-run.js _diceGot），没开掷骰的不取、不混。
const SIDE_TOP = 156      // 做完回来，这一块停在离顶多少（网页 kit/core.js done）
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

module.exports = {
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
    const mark = () => { this._handAt = 0; this._following = true; this._followAt = Date.now(); if (then) setTimeout(then, FOLLOW_MS) }
    if (this._sky && !(this._skySeen || {})[id]) {   // Skyline 不在屏的段量不到：露出它前面一段，它自然在下面
      if (look >= 0) return
      mark(); this.setData({ chapterGameAnchor: idOf(d.chapterParas[Math.max(0, i - 1)]) })
      return
    }
    this.createSelectorQuery().select('.chfull__scroll').fields({ node: true, rect: true, size: true, scrollOffset: true }).select('#' + id).boundingClientRect().select('#' + eye).boundingClientRect().exec((res) => {
      const box = res && res[0], at = res && res[1], on = res && res[2]
      if (this._playDisposed || !box || !at || !box.node || !box.node.scrollTo || (look >= 0 && !(on && on.bottom > box.top + 80 && on.top < box.top + box.height - 40))) return
      mark()
      const top = Math.max(0, Math.round(box.scrollTop + at.top - box.top - box.height * READ_AT))
      if (Math.abs(top - box.scrollTop) > 2) box.node.scrollTo({ top, animated: !this.data.reducedMotion })
    })
  },
  /** 正文滚了。不是自己滚的，就是玩家的手 */
  _narrHand() {
    const t = Date.now()
    if (this._following && t - this._followAt < FOLLOW_MS && !(this._storyTouchAt > this._followAt)) return
    this._following = false; this._handAt = t
  },
  /** Skyline 没有 this.animate，点开大图这一段走 worklet。true = 接走了；别的机器、减弱动态照原来的 */
  _heroGrow(from) {
    if (this.renderer !== 'skyline' || !wx.worklet || !this.applyAnimatedStyle || this.data.reducedMotion || !from || !from.width || !wx.worklet.spring) return false
    const mine = this._heroAt = {}, open = () => { if (this._heroAt === mine && !this._playDisposed && this.data.heroBox.show && !this.data.heroBox.on) this.setData({ 'heroBox.on': true }) }
    setTimeout(open, 300)   // 量不到、绑不上，图也要出来
    wx.createSelectorQuery().select('.lbx__img').boundingClientRect().exec((res) => {
      const to = res && res[0], W = wx.worklet
      if (this._heroAt !== mine || this._playDisposed || !this.data.heroBox.show || this.data.heroBox.on) return
      if (!to || !to.width) { open(); return }
      const px = W.shared(0), py = W.shared(0)
      const up = grow(px, py, from.left + from.width / 2 - (to.left + to.width / 2), from.top + from.height / 2 - (to.top + to.height / 2), from.width / to.width)
      this.applyAnimatedStyle('.lbx__img', up, { immediate: true }, (r) => {
        open(); px.value = W.spring(1, { stiffness: 230, damping: 20, mass: 1 }); py.value = W.spring(1, { stiffness: 179.4, damping: 17.6, mass: 1 })
        setTimeout(() => { if (this._heroAt === mine && !this._playDisposed && r && this.clearAnimatedStyle) try { this.clearAnimatedStyle('.lbx__img', [r.styleId], () => {}) } catch (e) { /* 已经关掉了 */ } }, GROW_MS)
      })
    })
    return true
  },
  /** 左上角、左边缘侧滑、安卓返回键都到 openLeaveConfirm，先问这里。支线的题开着：收题，正文还停在点开时那一行；选到第几步服务器记着，再点接着做。true = 接住了，不问离开 */
  _sideBack() {
    const d = this.data.dice
    if (!d.on || d.scene !== 'quiz' || !d.side && !(d.past && d.past.side) || (this._quizNow && this._quizNow.stop)) return false
    this._diceTell('question-close')
    return true
  },
  /** 支线那句写好了，题还盖着：把故事停到那一块，量出那句在哪，外壳照着飞。量不到就不给，外壳用自己的老位置 */
  _sideHome(said, cb, again) {
    const c = this.selectComponent('#diceSide'), W = (wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()).windowWidth
    if (!c || !c.where) return
    c.where().then((r) => {
      if (this._playDisposed) return
      if (!r) { if (!(again > 4)) setTimeout(() => this._sideHome(said, cb, (again || 0) + 1), 120); return }   // 服务器那份还没铺进来
      const give = (dy) => cb({ x: r.x - (W < 350 ? 20 : 28), y: r.y - dy - PAD, w: W })
      const far = r.top - Math.max(SIDE_TOP, ((this.data.chrome || {}).contentTop || 0) + 24)
      this.createSelectorQuery().select('.chfull__scroll').fields({ node: true, scrollOffset: true }).exec((res) => {
        const box = res && res[0]
        if (!box || !box.node || !box.node.scrollTo || Math.abs(far) < 2 || again === 9) { give(0); return }
        box.node.scrollTo({ top: Math.max(0, Math.round(box.scrollTop + far)), animated: false })
        setTimeout(() => this._sideHome(said, cb, 9), 60)   // 到底了滚不够，或者这台手机这时不肯滚：按实际停下的地方再量一次
      })
    })
  },
}
