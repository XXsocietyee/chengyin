// 圣诞寻树 · 一座城的路线地图(原型 xmasCity / xmMap):每条路线一种颜色的粗描边线,起点字母,树的小点。
// 点卡片 / 字母 / 树 / 线 → 面板换成这条路线的说明(按顺序的树、事实、返回 / 选择这条路线),镜头收到这条线,
// 下边距 = 面板实际高度(面板盖住的部分不算可见区)。不漂移、不自动转镜头;减少动态效果时也不震。
// 「选择这条路线」= 打开这条路线对应主题的详情 / 购买页(pages/topic/index/index?id=)。
const app = getApp()
const picker = require('../xmas-picker.js')
const mapStyle = require('../../../utils/map-style.js')
const { haptic } = require('../../../utils/motion.js')
const { readReducedMotion } = require('../../../utils/motion-preference.js')

Page({
  data: {
    statusBarHeight: app.globalData.statusBarHeight,
    navBarHeight: app.globalData.navBarHeight,
    found: true,
    title: '',
    best: '',
    routes: [],
    detail: null,
    sel: -1,
    markers: [],
    polyline: [],
    longitude: 121.47,
    latitude: 31.23,
    subkey: '',
    layerStyle: 1,
  },
  onLoad(options) {
    const c = picker.city(String((options && options.city) || ''))
    if (!c) { this.setData({ found: false }); return }
    this._city = c
    const st = mapStyle.mapStyleFor('black'), ctr = picker.center(c)
    this.setData({ title: c.name + ' · 圣诞寻树', best: c.best, routes: picker.routeCards(c), subkey: st.subkey, layerStyle: st.layerStyle,
      longitude: ctr.longitude, latitude: ctr.latitude, markers: picker.markers(c, -1), polyline: picker.polylines(c, -1) })
  },
  onReady() {
    if (!this._city) return
    this._map = wx.createMapContext('xmasMap', this)
    this._fit()
  },
  /** 取景:面板量出来再 includePoints(原生 map 没铺好时会吞掉,再补一次) */
  _fit() {
    const c = this._city, sel = this.data.sel
    if (!c || !this._map) return
    wx.createSelectorQuery().in(this).select('.xc-sheet').boundingClientRect((rect) => {
      const top = (this.data.statusBarHeight || 0) + (this.data.navBarHeight || 0)
      const padding = picker.fitPadding(rect ? rect.height : 320, top)
      const points = picker.fitPoints(c, sel)
      try { this._map.includePoints({ points, padding }) } catch (e) { /* 老基础库没有 includePoints:保持中心点 */ }
    }).exec()
  },
  _select(i) {
    const c = this._city
    if (!c || i === this.data.sel) return
    const detail = i >= 0 ? picker.routeDetail(c, i) : null
    this.setData({ sel: i, detail, markers: picker.markers(c, i), polyline: picker.polylines(c, i) }, () => {
      if (i >= 0) haptic({ type: 'light', reducedMotion: readReducedMotion() })
      wx.nextTick(() => this._fit())
    })
  },
  pickRoute(e) { this._select(Number(e.currentTarget.dataset.i)) },
  onMarkerTap(e) {
    const c = this._city
    if (!c) return
    const i = picker.routeOfMarker(c, e.detail && e.detail.markerId, this.data.sel)
    if (i >= 0) this._select(i)
  },
  onMapTap(e) {
    const c = this._city, d = e && e.detail
    if (!c || !d || d.longitude == null || !this._map) return
    this._map.getScale({ success: (res) => {
      const i = picker.routeNear(c, Number(d.longitude), Number(d.latitude), picker.tapToleranceM(res && res.scale, Number(d.latitude)))
      if (i >= 0) this._select(i)
    } })
  },
  backToCity() { this._select(-1) },
  chooseRoute() {
    const d = this.data.detail
    if (!d || this._navigating) return
    this._navigating = true
    wx.navigateTo({ url: '/pages/topic/index/index?id=' + d.topicId, complete: () => { this._navigating = false } })
  },
  onShareAppMessage() {
    const c = this._city
    return { title: c ? c.name + ' · 圣诞寻树' : '圣诞寻树', path: '/subpackageRoam/xmas/city/index?city=' + (c ? c.id : ''), imageUrl: c ? c.cover : picker.cover }
  },
  goBack() {
    if (getCurrentPages().length > 1) wx.navigateBack()
    else wx.redirectTo({ url: '/subpackageRoam/xmas/index' })
  },
})
