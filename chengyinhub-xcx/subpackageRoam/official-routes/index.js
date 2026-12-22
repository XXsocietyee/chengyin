// 官方路线列表。GET /api/preset/route/list(只读,后端只回已上架路线)
// + A-03:平台在售的城市线路(POST /api/topic/list product_type=CLASSIC,与首页主题列表同源,只留来源为官方的)。
const app = getApp()
const { isBizOk } = require('../../utils/response-shape.js'); const pageMotion = require('../../utils/page-motion.js')
const { normalizeRouteList, normalizePlatformCityTopics } = require('../utils/official-route.js')
const xmasEntry = require('../utils/xmas-entry.js')   // 圣诞寻树:31 个主题上架后收成一张入口卡

const TOPIC_PAGE_SIZE = 50
const TOPIC_MAX_PAGES = 4

Page({
  data: {
    statusBarHeight: app.globalData.statusBarHeight,
    navBarHeight: app.globalData.navBarHeight,
    state: 'loading', // loading | ready | empty | error
    routes: [],
    xmas: null,   // 圣诞寻树入口卡:列表里出现任一圣诞主题(=已上架)才显示
  },
  onLoad() { this.load() },
  load() {
    const that = this
    const seq = (this._seq = (this._seq || 0) + 1)
    this.setData({ state: 'loading' })
    let presets = null
    let topics = null
    let pending = 2
    const done = () => {
      if (seq !== that._seq || --pending > 0) return
      if (!presets && !topics) { that.setData({ state: 'error' }); return }
      const xmasLive = (topics || []).some((r) => xmasEntry.isXmasTopic(r.id))
      const merged = (presets || []).map((r) => Object.assign({ key: 'p' + r.id, kind: 'preset' }, r)).concat((topics || []).filter((r) => !xmasEntry.isXmasTopic(r.id)))
      const routes = merged.map((r) => Object.assign({}, r, { cover: r.previewImg ? app.getImgUrl(r.previewImg) : '' }))
      const xmas = xmasLive ? { line: xmasEntry.line, cover: xmasEntry.cover } : null
      pageMotion.enter(that, 'pmList'); that.setData({ routes, xmas, state: routes.length || xmas ? 'ready' : 'empty' })
      if (xmas) app.sendRequest({ url: '/api/festival/calendar', method: 'GET', hideLoading: true, autoErrorToast: false, success(r) { if (seq === that._seq && ((r && r.data) || r || {}).xmasRetired === true) that.setData({ xmas: null, state: routes.length ? 'ready' : 'empty' }) }, fail() {}, successStatusAbnormal() {} })   // r17-L16 §1:服务端判圣诞退役才收起入口卡;读不到 / 报错都保持原样(fail-open)
    }
    app.sendRequest({
      url: '/api/preset/route/list', method: 'GET', hideLoading: true, silentError: true,
      success(res) { if (seq === that._seq) presets = isBizOk(res) ? normalizeRouteList(res.data) : null; done() },
      fail() { done() },
    })
    const acc = []
    const loadTopics = (pageNum) => {
      app.sendRequest({
        url: '/api/topic/list', method: 'POST', auth: false, hideLoading: true, silentError: true,
        data: { pageNum, pageSize: TOPIC_PAGE_SIZE, product_type: 'CLASSIC' },
        success(res) {
          if (seq !== that._seq) return
          const rows = isBizOk(res) && res.data && Array.isArray(res.data.rows) ? res.data.rows : null
          const page = rows ? normalizePlatformCityTopics(rows) : null
          if (!page) { topics = acc.length ? acc : null; done(); return }
          acc.push.apply(acc, page)
          const total = Number(res.data.total) || 0
          if (pageNum < TOPIC_MAX_PAGES && pageNum * TOPIC_PAGE_SIZE < total && rows.length) { loadTopics(pageNum + 1); return }
          topics = acc; done()
        },
        fail() { if (seq !== that._seq) return; topics = acc.length ? acc : null; done() },
      })
    }
    loadTopics(1)
  },
  openRoute(e) {
    const id = e.currentTarget.dataset.id
    if (!id || this._navigating) return   // L05-148
    this._navigating = true
    const url = e.currentTarget.dataset.kind === 'topic'
      ? `/pages/topic/index/index?id=${encodeURIComponent(id)}`
      : `/subpackageRoam/official-route/index?id=${encodeURIComponent(id)}`
    wx.navigateTo({ url, complete: () => { this._navigating = false } })
  },
  openXmas() {
    if (this._navigating) return
    this._navigating = true
    wx.navigateTo({ url: '/subpackageJourney/pages/xmas/index', complete: () => { this._navigating = false } })
  },
  goBack() {
    if (getCurrentPages().length > 1) wx.navigateBack()
    else wx.switchTab({ url: '/pages/roam/index' })
  },
})
