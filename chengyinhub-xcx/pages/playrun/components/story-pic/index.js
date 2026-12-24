'use strict'
// 故事图片随手指揭开。算法 model.js,样子 draw.js,WebView 驱动 reveal.wxs,Skyline 驱动 sky.js;这里只接线。接法见 HOOK.md。
const M = require('./model.js')
const D = require('./draw.js')
const SKY = require('./sky.js')
const { skin } = require('../../skins/index.js')
const NEAR = 300   // 离屏 300px 内就备好,进屏时已经接上

Component({
  properties: {
    show: { type: Boolean, value: true },
    look: { type: String, value: 'stardust' },
    pal: { type: String, value: 'default' },
    run: { type: null, value: null },
    reduced: { type: Boolean, value: false },
    pet: { type: String, value: 'peng' },
    petName: { type: String, value: '' },
    data: { type: null, value: null },   // { id, src, alt, seen, h }
  },
  data: { sky: false, src: '', box: '', open: false, fail: false, wins: [], foot: '', fade: '', go: '' },
  observers: {
    'show, look, pal, reduced, data': function () { this._sync() },
  },
  lifetimes: {
    attached() {
      const W = typeof wx !== 'undefined' && wx.worklet
      this._sky = !!(this.renderer === 'skyline' && W && typeof this.applyAnimatedStyle === 'function')
      if (this._sky) this.setData({ sky: true, foot: D.foot() })
    },
    ready() { this._watch() },
    detached() {
      this._gone = true
      if (this._io) { this._io.disconnect(); this._io = null }
      this._unseat()
      this._unbindWins()
      this._host = this._g = null
    },
  },
  methods: {
    /** 页面接线:host = 页面,scroll = 滚动容器选择器,top = 滚动位置的 worklet 共享变量(只有 Skyline 要) */
    link(o) {
      this._host = (o && o.host) || null
      this._scroll = (o && o.scroll) || ''
      this._top = (o && o.top) || null
      this.relink()
    },
    /** 上方内容增减以后叫一次:重新量位置。进度不会倒退 */
    relink() { if (this._near) this._drive() },
    /** 已经滑到底、再也滑不上去时叫一次:直接揭完 */
    settle() { if (this._near) this._onFull() },

    _sync() {
      const p = this.properties, n = M.norm(p.data), d = this.data, next = {}
      if (n.id !== this._id) { this._id = n.id; this._sent = n.seen; this._ended = n.seen; this._full = false; this._loaded = false; this._src = ''; next.fail = false; this._unbindWins(); this._unseat(); if (this._g) { this._g.p.value = 0; this._g.fin.value = 0 } }
      if (n.seen) this._sent = this._ended = true
      if (n.src !== this._src) { this._src = n.src; this._loaded = false; next.fail = false }   // 卸图(src 空)再装回:_full 还在,不重盖
      next.src = n.src
      next.box = n.h ? 'height:' + n.h + 'px;padding-bottom:0;' : ''
      next.open = !!(n.seen || p.reduced || this._full)
      next.fade = D.fade(skin(p.look, p.pal).bg)
      if (p.look !== this._look) { this._look = p.look; next.wins = D.wins(p.look); this._unbindWins() }
      if (next.open || !p.show) next.go = ''
      const changed = Object.keys(next).some((k) => next[k] !== d[k]), v = Object.assign({}, d, next)
      if (p.reduced) this._stopDrift()
      const after = () => { if (this.data.open) this._unbindWins(); if (this._near) this._drive(); this._note() }
      if (changed) this.setData({ src: v.src, box: v.box, open: v.open, fail: v.fail, wins: v.wins, fade: v.fade, go: v.go }, after); else after()
    },
    _watch() {
      if (this._gone) return
      this._io = this.createIntersectionObserver({ thresholds: [0, 0.01] })
      this._io.relativeToViewport({ top: NEAR, bottom: NEAR }).observe('.sp', (r) => {
        if (this._gone) return
        this._near = r.intersectionRatio > 0
        if (this._near) { this._drive(); this._note() } else if (this.data.go) this.setData({ go: '' })
      })
    },
    /** 量一次框和滚动区,接上驱动。只在进屏、换图、换外观、relink 时走,滚动中不走 */
    _drive() {
      if (this._gone || !this.properties.show) return
      const open = this.data.open
      if (this._sky && !this._top) { if (!open) this._onFull(); return }   // 没接线就没有滚动位置:直接露出来
      if (open && (this.properties.reduced || !this._host)) return
      const tok = this._tok = (this._tok || 0) + 1
      let me = null, box = null, wait = this._host ? 2 : 1
      const got = () => {
        if (--wait || this._gone || tok !== this._tok || !me || !me.height) return
        if (!box || !box.height) box = { top: 0, height: (wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()).windowHeight, scrollTop: 0 }
        const y0 = me.top - box.top + (box.scrollTop || 0)
        if (this._sky) { this._bindSky(y0, me.height, box.height); this._seat(box) } else this._bindWeb(y0, me.height, box)
      }
      if (this._host) this._host.createSelectorQuery().select(this._scroll).fields({ rect: true, size: true, scrollOffset: true }).exec((r) => { box = r && r[0]; got() })
      this.createSelectorQuery().select('.sp').boundingClientRect().exec((r) => { me = r && r[0]; got() })
    },
    _bindWeb(y0, h, box) {
      const slow = !this.properties.reduced && !!this._host && !!this.id && typeof this._host.animate === 'function'
      if (!this.data.open) this.setData({ go: [D.edge(this.properties.look), box.top, box.height, slow ? 1 : 0].join() + '#' + this._id })
      if (!slow) return
      const t = M.timeline(y0, h, box.height), key = t && [t.start, t.end, h].join()
      if (!t || key === this._driftKey) return
      this._driftKey = key
      // 交给系统的滚动时间线:挂一次,以后滚动不再经过我们的代码
      this._host.animate('#' + this.id + ' >>> .sp__im', [{ translateY: t.from, ease: 'linear' }, { translateY: t.to, ease: 'linear' }], 1000,
        { scrollSource: this._scroll, orientation: 'vertical', timeRange: 1000, startScrollOffset: t.start, endScrollOffset: t.end })
    },
    _bindSky(y0, h, H) {
      const W = wx.worklet
      if (!this._g) this._g = { top: this._top, y0: W.shared(0), H: W.shared(0), h: W.shared(0), p: W.shared(0), fin: W.shared(0) }
      const g = this._g
      g.y0.value = y0; g.h.value = h; g.H.value = H
      if (!this.properties.reduced && !this._drifting) { this._drifting = true; this.applyAnimatedStyle('.sp__im', SKY.driftUpdater(g), { immediate: true }, (r) => { this._driftId = r && r.styleId }) }
      if (this.data.open || this._wins) return
      const done = this._onFull.bind(this), k = D.edge(this.properties.look), band = k === 'slat' ? -1 : M.BAND[k]
      const list = this._wins = [], off = (s, id) => this.clearAnimatedStyle(s, [id], () => {})
      this.data.wins.forEach((w) => ['.sp__w--', '.sp__c--'].forEach((s, img) => {
        if (this._wins !== list) return   // 接到一半就揭满了
        const on = { s: s + w.i, id: null }
        list.push(on)
        this.applyAnimatedStyle(on.s, SKY.winUpdater(g, band, w.i, !!img, W.runOnJS, done), { immediate: true }, (r) => { on.id = r && r.styleId; if (this._wins !== list && on.id != null) off(on.s, on.id) })
      }))
    },
    _stopDrift() {
      if (this._driftKey && this._host && this._host.clearAnimation) this._host.clearAnimation('#' + this.id + ' >>> .sp__im')
      if (this._drifting && this._driftId != null) this.clearAnimatedStyle('.sp__im', [this._driftId], () => {})
      this._driftKey = ''
      this._drifting = false
    },
    _unbindWins() {
      const on = this._wins
      this._wins = null
      if (on && this.clearAnimatedStyle) on.forEach((c) => { if (c.id != null) this.clearAnimatedStyle(c.s, [c.id], () => {}) })
    },
    /** Skyline 的滚动位置偶尔对不上（正文在上面加了、收了），揭一半就停住。图真到了揭满的高度，不管算到几，都揭完 */
    _seat(box) {
      if (this.data.open || this._up) return
      const H = (wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()).windowHeight
      this._up = this.createIntersectionObserver({ thresholds: [0, 0.01] })
      this._up.relativeToViewport({ top: 9999, bottom: -Math.max(0, H - box.top - 0.48 * box.height) }).observe('.sp', (r) => {
        if (r.intersectionRatio <= 0 || this._gone || this.data.open || this._late) return
        const g = this._g, rest = g ? 1 - g.p.value : 0
        if (rest > 0) g.p.value = wx.worklet.timing(1, { duration: 320 })
        this._late = setTimeout(() => { this._late = 0; this._onFull() }, rest > 0 ? 340 : 0)
      })
    },
    _unseat() { if (this._up) { this._up.disconnect(); this._up = null } if (this._late) { clearTimeout(this._late); this._late = 0 } },
    /** 揭满:露出底下那张整图、拆掉窗(同一次 setData,不会闪),永远不再盖回。先拆节点再解绑:反过来窗会先跳回框外 */
    _onFull() {
      if (this._gone || this._full) return
      this._full = true
      this._unseat()
      this.setData({ open: true, go: '' }, () => { this._unbindWins(); this._note() })
    },
    onLoad() { this._loaded = true; this._note() },
    onError() {
      this._full = true
      this.setData({ fail: true, open: true, go: '' }, () => this._unbindWins())
      this.triggerEvent('act', { type: 'pic-fail', payload: { id: this._id } })
      this._end()
    },
    /** 图到了、也揭满了、人也到了,才算看过。每张只报一次 */
    _note() {
      if (this._sent || this._gone || !this._loaded || !this._near || !this.data.open || !this.properties.show) return
      this._sent = true
      this.triggerEvent('act', { type: 'pic-seen', payload: { id: this._id } })
      this._end()
    },
    _end() { if (!this._ended) { this._ended = true; this.triggerEvent('done', { id: this._id }) } },
  },
})
