// 圣诞寻树 · 一座城(原型 xmasCity,12-06 定稿):地图铺满,玻璃面板贴底。
//   列表:续玩条(只认这座城的上一局)→ 粗体城市介绍 + 出发时段 → 每条路线一张卡(路线色左边条、字母圆、读数、绿色适合谁)
//        → 左下「已点亮 / 总数 · 图鉴」+ 提示。点卡 / 地图上的起点 / 路线 / 树 → 面板换成这条路线的说明
//        (读数、出发点、事实、按顺序的树),返回 / 选择这条路线。
//   地图层归本地 lane(底图图片、3D 树、折线、缩放、飞行),画在 .xm-mapslot 里,只读 data.mapSlot:
//     mapSlot = { city, sel, tree3d, routes[{i,id,letter,colour,on,line[[lng,lat]]}], starts[{i,letter,colour,on,lng,lat}],
//                 trees[{id,name,lng,lat,n(第几棵,0=不在选中路线),dim,got,paid,shop,route}], padding{top,right,bottom,left}(px,底边 = 面板实测高 + 24) }
//   地图组件 subpackageJourney/components/xmas-map(本地 lane):bind:route → onMapRoute({ detail: { index } });bind:tree → onMapTree({ detail: { id } })。
//   坐标交给地图前已换成 WGS-84(烘图口径,见 xmas-picker.js gcj2wgs)。
// 「选择这条路线」→ 直接打开这条路线对应主题的详情 / 购买页(pages/topic/index/index?id=)。
//   2026-12-14 业主:去掉中间那张蓝色毛衣翻板 + 落雪。
const app = getApp()
const picker = require('../xmas-picker.js')
const toast = require('../../../../utils/toast.js')
const { haptic } = require('../../../../utils/motion.js')
const { readReducedMotion } = require('../../../../utils/motion-preference.js')
const { ticketWalletUrl } = require('../../../utils/ticket-wallet-url.js')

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
    solo: false,
    bookOpen: false,
    bookIn: false,
    book: null,
  },
  onLoad(options) {
    const id = String((options && options.city) || '')
    if (picker.isHiddenCity(id)) {
      this.setData({ found: false })
      wx.redirectTo({ url: '/subpackageJourney/pages/xmas/index' })
      return
    }
    const c = picker.city(id)
    if (!c) {
      // 1.05 carol-taps A16:首页按远端清单露出的新城,本地包里还没有:先等清单拉完再找;还没有就回选城页,不停在空页
      if (this._catalogTried) { this.setData({ found: false }); wx.redirectTo({ url: '/subpackageJourney/pages/xmas/index' }); return }
      this._catalogTried = true
      picker.loadRemoteCatalog(() => {
        this.onLoad(options)
        if (this._city && this._readied) { this.onShow(); this.onReady() }
      })
      return
    }
    this._city = c
    const rm = readReducedMotion()
    this._bookFirst = String((options && options.book) || '') === '1'   // 完成面板「本城图鉴」过来:进页就打开图鉴(原型 xmDone → xmBook)
    // 2026-12-14 业主:一条路线的城不放地图。首页 / 分享 / 收尾面板直接进城的链接 → 换成这条路线的主题页(redirectTo,返回回到来处);
    // 从收尾面板「本城图鉴」过来只开图鉴,关掉图鉴就回去,不露地图。
    this._solo = picker.soloRouteUrl(c)
    if (this._solo && !this._bookFirst) {
      this.setData({ solo: true })
      wx.redirectTo({ url: this._solo })
      return
    }
    this.setData({ rm, solo: !!this._solo, title: c.name + ' · 圣诞寻树', routes: picker.routeCards(c) })
  },
  onShow() {
    const c = this._city
    if (!c || this._solo) return
    const sync = (cur) => {
      this._city = cur
      this._col = picker.readCol()
      const resume = picker.readResume(null, cur.id, (app.getUserID && app.getUserID()) || '')
      this.setData({ title: cur.name + ' · 圣诞寻树', routes: picker.routeCards(cur), head: picker.cityHead(cur, this._col), resume: resume && !resume.done ? resume : null }, () => this._layout())
    }
    sync(c)
    picker.loadRemoteCatalog((changed) => {
      if (!changed) return
      const fresh = picker.city(c.id)
      if (fresh) sync(fresh)
    })
  },
  onReady() {
    this._readied = true
    if (this._solo && !this._bookFirst) return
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
    if (!c || this._solo) return
    wx.createSelectorQuery().in(this).select('#xcSheet').boundingClientRect((rect) => {
      const top = (this.data.statusBarHeight || 0) + (this.data.navBarHeight || 0)
      let winH = 844
      try { winH = wx.getWindowInfo().windowHeight || winH } catch (e) { /* 老基础库:按 844 估 */ }
      const sh = rect ? winH - rect.top : 330   // 面板顶到屏底(含底部留白)都算被盖住
      this.setData({ mapSlot: picker.mapSlot(c, this.data.sel, this._col, sh, top, true) })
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
    const d = this.data.detail
    if (!d || this._navigating) return
    this._navigating = true
    haptic({ type: 'light', reducedMotion: this.data.rm })
    wx.navigateTo({ url: '/pages/topic/index/index?id=' + d.topicId, complete: () => { this._navigating = false } })
  },
  /** 1.05 carol-taps A11 / A12:栈里已有这一局的游玩页(从游玩页「本城图鉴」过来)就回到那一页,不再叠一个;
   *  否则去票夹落在这条路线的票上,由票夹按票的真实状态(已退款 / 已通关 / 未购买)决定能不能开始 */
  continueRun() {
    const r = this.data.resume
    if (!r || this._navigating) return
    const stack = typeof getCurrentPages === 'function' ? getCurrentPages() : []
    const at = stack.findIndex((p) => p && p.route === 'pages/play/index' && String((p.options || {}).topicId || '') === String(r.topicId))
    if (at >= 0) { wx.navigateBack({ delta: stack.length - 1 - at, fail: () => wx.redirectTo({ url: ticketWalletUrl(r.topicId) }) }); return }
    this._navigating = true
    wx.navigateTo({ url: ticketWalletUrl(r.topicId), complete: () => { this._navigating = false } })
  },
  /** 不再提示(原「重新开始」):只清本机续玩记录(原型 XRUN.set(null)),服务端进度、图鉴里点亮的树都留着 */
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
    const after = () => { if (this._solo) this.goBack() }   // 一条路线的城:图鉴后面没有地图,关掉就回去
    if (this.data.rm) { this.setData({ bookOpen: false, bookIn: false }, after); return }
    this.setData({ bookIn: false })
    setTimeout(() => this.setData({ bookOpen: false }, after), 300)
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
  // r17-L24 c8 P2-4:城市圣诞页是公开内容,朋友圈单页模式可直接打开
  onShareTimeline() {
    const c = this._city
    return { title: c ? c.name + ' · 圣诞寻树' : '圣诞寻树', query: c ? 'city=' + c.id : '', imageUrl: c ? c.cover : picker.cover }
  },
  goBack() {
    if (this.data.bookOpen && !this._solo) { this.closeBook(); return }
    if (getCurrentPages().length > 1) wx.navigateBack()
    else wx.redirectTo({ url: '/subpackageJourney/pages/xmas/index' })
  },
})
