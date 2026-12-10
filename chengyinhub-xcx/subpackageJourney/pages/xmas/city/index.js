// 圣诞寻树 · 一座城(原型 xmasCity,12-06 定稿):地图铺满,玻璃面板贴底。
//   列表:续玩条(只认这座城的上一局)→ 粗体城市介绍 + 出发时段 → 每条路线一张卡(路线色左边条、字母圆、读数、绿色适合谁)
//        → 左下「已点亮 / 总数 · 图鉴」+ 提示。点卡 / 地图上的起点 / 路线 / 树 → 面板换成这条路线的说明
//        (读数、出发点、事实、按顺序的树),返回 / 选择这条路线。
//   地图层归本地 lane(底图图片、3D 树、折线、缩放、飞行),画在 .xm-mapslot 里,只读 data.mapSlot:
//     mapSlot = { city, sel, tree3d, routes[{i,id,letter,colour,on,line[[lng,lat]]}], starts[{i,letter,colour,on,lng,lat}],
//                 trees[{id,name,lng,lat,n(第几棵,0=不在选中路线),dim,got,paid,shop,route}], padding{top,right,bottom,left}(px,底边 = 面板实测高 + 24) }
//   地图组件 subpackageJourney/components/xmas-map(本地 lane):bind:route → onMapRoute({ detail: { index } });bind:tree → onMapTree({ detail: { id } })。
//   坐标交给地图前已换成 WGS-84(烘图口径,见 xmas-picker.js gcj2wgs)。
// 「选择这条路线」= 毛衣翻板从底边翻起(原型 xmFlipUp:圣诞颂歌 / 城 · 路线 / 出发,停 2.6s 或点一下就翻走)
//   → 打开这条路线对应主题的详情 / 购买页(pages/topic/index/index?id=)。
const { t, attach } = require('../../../../utils/i18n.js')
const I18N_NS = require('../../../i18n/journey.js')
const app = getApp()
const picker = require('../xmas-picker.js')
const toast = require('../../../../utils/toast.js')
const { haptic } = require('../../../../utils/motion.js')
const { readReducedMotion } = require('../../../../utils/motion-preference.js')
const knit = require('../knit-anim.js')
const FLIP_EASE = 'cubic-bezier(.2,.8,.2,1)'   // 原型 xmFlipUp 翻起
const FLIP_OUT_EASE = 'cubic-bezier(.6,0,.8,.4)'   // 原型 xmFlipUp 翻走

Page({
  data: {
    statusBarHeight: app.globalData.statusBarHeight,
    navBarHeight: app.globalData.navBarHeight,
    found: true,
    rm: false,
    title: '',
    head: { blurb: '', best: '', got: 0, total: 0 },
    routes: [],
    detail: null,
    sel: -1,
    paneIn: false,
    resume: null,
    mapSlot: null,
    nomap: false,
    bookOpen: false,
    bookIn: false,
    book: null,
    flip: null,      // { title, sub }:选定路线后的毛衣翻板
    flipOn: false,
    flipGo: false,
    flipPre: false,  // 翻起之前先立在 -88°(免得动画接手前闪一帧平的)
  },
  onLoad(options) {
    attach(this, I18N_NS)
    const id = String((options && options.city) || '')
    if (picker.isHiddenCity(id)) {
      this.setData({ found: false })
      wx.redirectTo({ url: '/subpackageJourney/pages/xmas/index' })
      return
    }
    const c = picker.city(id)
    if (!c) { this.setData({ found: false }); return }
    this._city = c
    const rm = readReducedMotion()
    this._bookFirst = String((options && options.book) || '') === '1'   // 完成面板「本城图鉴」过来:进页就打开图鉴(原型 xmDone → xmBook)
    this.setData({ rm, title: c.name + ' · 圣诞寻树', routes: picker.routeCards(c) })
  },
  onShow() {
    const c = this._city
    if (!c) return
    this._col = picker.readCol()
    const resume = picker.readResume(null, c.id)
    this.setData({ head: picker.cityHead(c, this._col), resume: resume && !resume.done ? resume : null }, () => this._layout())
  },
  onReady() {
    this._paneIn()
    if (this._bookFirst) { this._bookFirst = false; this.openBook() }
  },
  /** 面板内容换屏:淡入上浮(原型是高度 340ms 形变;这里不动高度属性,只过渡 opacity / transform) */
  _paneIn() {
    if (this.data.rm) { this.setData({ paneIn: true }, () => this._layout()); return }
    this.setData({ paneIn: false }, () => setTimeout(() => this.setData({ paneIn: true }, () => this._layout()), 16))
  },
  /** 量面板高度 → 地图层的下边距(面板盖住的那截不算可见区) */
  _layout() {
    const c = this._city
    if (!c) return
    wx.createSelectorQuery().in(this).select('#xcSheet').boundingClientRect((rect) => {
      const top = (this.data.statusBarHeight || 0) + (this.data.navBarHeight || 0)
      let winH = 844
      try { winH = wx.getWindowInfo().windowHeight || winH } catch (e) { /* 老基础库:按 844 估 */ }
      const sh = rect ? winH - rect.top : 330   // 面板顶到屏底(含底部留白)都算被盖住
      this.setData({ mapSlot: picker.mapSlot(c, this.data.sel, this._col, sh, top) })
    }).exec()
  },
  _select(i) {
    const c = this._city
    if (!c || i === this.data.sel) return
    const detail = i >= 0 ? picker.routeDetail(c, i) : null
    this.setData({ sel: i, detail }, () => {
      if (i >= 0) haptic({ type: 'light', reducedMotion: this.data.rm })
      this._paneIn()
    })
  },
  pickRoute(e) { this._select(Number(e.currentTarget.dataset.i)) },
  onMapFail() { this.setData({ nomap: true }) },
  onMapRoute(e) {
    const i = Number(e && e.detail && e.detail.index)
    if (Number.isInteger(i) && this._city && this._city.routes[i]) this._select(i)
  },
  /** 点到一棵树:属于哪条路线就打开那条(选中的路线里有它就留着),并报树名(原型 toast) */
  onMapTree(e) {
    const c = this._city, id = e && e.detail && e.detail.id
    const ti = c ? c.trees.findIndex((t) => t.id === id) : -1
    if (ti < 0) return
    const sel = this.data.sel
    const k = sel >= 0 && c.routes[sel].stops.indexOf(ti) >= 0 ? sel : c.routes.findIndex((r) => r.stops.indexOf(ti) >= 0)
    if (k >= 0 && k !== sel) this._select(k)
    toast(picker.treeToast(c, c.trees[ti]))
  },
  backToCity() { this._select(-1) },
  chooseRoute() {
    const d = this.data.detail, c = this._city
    if (!d || !c || this._navigating || this.data.flip) return
    this._flipTopic = d.topicId
    this._flipGone = false
    const turn = !this.data.rm && typeof this.animate === 'function'
    this.setData({ flip: { title: t(I18N_NS, 'christmasCarol'), sub: c.name + ' · ' + d.name }, flipOn: false, flipGo: false, flipPre: turn }, () => {
      this._flipKnit()
      const settled = () => {
        if (this._flipGone || !this.data.flip) return
        haptic({ type: 'light', reducedMotion: this.data.rm })
        this.setData({ flipOn: true })
        this._flipGoT = setTimeout(() => { if (!this._flipGone) this.setData({ flipGo: true }) }, 400)
        this._flipAutoT = setTimeout(() => this.leaveFlip(), this.data.rm ? 2400 : 2600)
      }
      if (!turn) { settled(); return }
      // 原型:rotateX −88° → 过头到 8°(78%)→ 放平,1100ms;透视 900px 写在 .xflip 上
      this.animate('#xflipP', [{ offset: 0, rotateX: -88, opacity: 0.2, ease: FLIP_EASE }, { offset: 0.78, rotateX: 8, opacity: 1, ease: FLIP_EASE }, { offset: 1, rotateX: 0, opacity: 1 }], 1100, settled)
    })
  },
  /** 翻板上的毛衣与雪:毛衣织一次存在离屏画布里,每帧贴上去再落雪。画布没出来也不挡路(字和按钮照常)。 */
  _flipKnit() {
    wx.createSelectorQuery().in(this).select('#xflipKnit').fields({ node: true, size: true }).exec((res) => {
      const node = res && res[0] && res[0].node, w = res && res[0] && res[0].width, h = res && res[0] && res[0].height
      if (!node || !w || !h || !this.data.flip) return
      let dpr = 1, safeTop = 0, safeBottom = 0
      try {
        const info = wx.getWindowInfo() || {}
        dpr = Math.min(2, info.pixelRatio || 1)
        if (info.safeArea) { safeTop = info.safeArea.top || 0; safeBottom = Math.max(0, (info.screenHeight || h) - info.safeArea.bottom) }
      } catch (e) { dpr = 1 }
      const k = w / 390, W = 390, H = h / k   // 原型的 390 宽逻辑屏
      node.width = Math.round(w * dpr); node.height = Math.round(h * dpr)
      const ctx = node.getContext('2d')
      let sheet = null
      try {
        sheet = wx.createOffscreenCanvas({ type: '2d', width: node.width, height: node.height })
        const sc = sheet.getContext('2d'); sc.scale(dpr * k, dpr * k)
        knit.panel(sc, W, H, safeTop / k, safeBottom / k)
      } catch (e) { sheet = null }
      ctx.scale(dpr * k, dpr * k)
      if (!sheet) { knit.panel(ctx, W, H, safeTop / k, safeBottom / k); return }   // 没有离屏画布:只铺毛衣,不落雪
      const flakes = knit.flakes(80, W, H), still = this.data.rm
      this._flipNode = node
      const loop = () => {
        if (!this.data.flip || this._flipDead) return
        ctx.drawImage(sheet, 0, 0, W, H)
        knit.snow(ctx, flakes, W, H, still)
        if (!still) this._flipRaf = node.requestAnimationFrame(loop)
      }
      try { loop() } catch (e) { knit.panel(ctx, W, H, safeTop / k, safeBottom / k) }   // 离屏画布贴不上来:直接铺毛衣,不落雪
    })
  },
  /** 翻走(点一下 / 到时间),再去这条路线的主题页 */
  leaveFlip() {
    if (this._flipGone || !this.data.flip) return
    this._flipGone = true
    clearTimeout(this._flipGoT); clearTimeout(this._flipAutoT)
    const go = () => {
      if (this._navigating) return
      this._navigating = true
      wx.navigateTo({ url: '/pages/topic/index/index?id=' + this._flipTopic, complete: () => { this._navigating = false; this._flipEnd() } })
    }
    if (this.data.rm || typeof this.animate !== 'function') { go(); return }
    this.animate('#xflipP', [{ offset: 0, rotateX: 0, opacity: 1, ease: FLIP_OUT_EASE }, { offset: 1, rotateX: 80, opacity: 0 }], 520, go)
  },
  _flipEnd() {
    const node = this._flipNode
    if (node && this._flipRaf && node.cancelAnimationFrame) node.cancelAnimationFrame(this._flipRaf)
    this._flipNode = null
    if (this.data.flip) this.setData({ flip: null, flipOn: false, flipGo: false, flipPre: false })
  },
  onUnload() {
    this._flipDead = true
    clearTimeout(this._flipGoT); clearTimeout(this._flipAutoT)
    const node = this._flipNode
    if (node && this._flipRaf && node.cancelAnimationFrame) node.cancelAnimationFrame(this._flipRaf)
  },
  continueRun() {
    const r = this.data.resume
    if (!r || this._navigating) return
    this._navigating = true
    const url = r.regId
      ? '/pages/play/index?topicId=' + r.topicId + '&registrationId=' + r.regId + '&entry=ticket'
      : '/pages/topic/index/index?id=' + r.topicId
    wx.navigateTo({ url, complete: () => { this._navigating = false } })
  },
  /** 重新开始:只清续玩记录(原型 XRUN.set(null)),图鉴里点亮的树留着 */
  restart() {
    picker.clearResume()
    this.setData({ resume: null }, () => this._layout())
  },
  openBook() {
    const c = this._city
    if (!c) return
    this.setData({ book: picker.book(c, this._col || picker.readCol()), bookOpen: true, bookIn: this.data.rm }, () => {
      if (!this.data.rm) setTimeout(() => this.setData({ bookIn: true }), 16)
    })
  },
  closeBook() {
    if (!this.data.bookOpen) return
    if (this.data.rm) { this.setData({ bookOpen: false, bookIn: false }); return }
    this.setData({ bookIn: false })
    setTimeout(() => this.setData({ bookOpen: false }), 300)
  },
  onBookImgError(e) {
    const i = Number(e.currentTarget.dataset.i)
    if (Number.isInteger(i) && this.data.book && this.data.book.cells[i]) this.setData({ ['book.cells[' + i + '].bad']: true })
  },
  /** 点格子看大图(原型 lightbox) */
  previewTree(e) {
    const cells = (this.data.book && this.data.book.cells) || []
    const cur = cells[Number(e.currentTarget.dataset.i)]
    if (!cur || !cur.src || cur.bad) return
    wx.previewImage({ current: cur.src, urls: cells.filter((x) => x.src && !x.bad).map((x) => x.src) })
  },
  noop() {},
  onShareAppMessage() {
    const c = this._city
    return { title: c ? c.name + ' · 圣诞寻树' : '圣诞寻树', path: '/subpackageJourney/pages/xmas/city/index?city=' + (c ? c.id : ''), imageUrl: c ? c.cover : picker.cover }
  },
  goBack() {
    if (this.data.flip) { this.leaveFlip(); return }
    if (this.data.bookOpen) { this.closeBook(); return }
    if (getCurrentPages().length > 1) wx.navigateBack()
    else wx.redirectTo({ url: '/subpackageJourney/pages/xmas/index' })
  },
})
