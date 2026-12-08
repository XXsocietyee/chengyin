// 主题票夹(xfer-20261207 HOME,原型 home.js showHome 1:1):本城编辑精选的主题叠成一摞票,点票条展开,「选择」进主题页开始。
// 数据与首页编辑精选同源(/api/topic/list + home-city-lists 的城市口径),这里不另起推荐规则。
// 进场:整摞从屏幕下方 900px 处逐张(45ms 一张)弹上来,与原型 .tkh:not(.in) → .tkh.in 相同;减少动态效果时直接到位。
const app = getApp()
const homeCityLists = require('../../../utils/index/home-city-lists.js')
const { readReducedMotion } = require('../../../utils/motion-preference.js')
const { toTicket, layout, coverFit } = require('../utils/ticket-stack.js')

Page({
  data: { tickets: [], rows: [], fits: [], height: 0, state: 'loading', reduced: false, entered: false },
  onLoad(options) {
    this._city = decodeURIComponent((options && options.city) || '')
    this._open = 0
    this.setData({ reduced: !!readReducedMotion() })
    this.load()
  },
  onUnload() { clearTimeout(this._enterTimer) },
  load() {
    this.setData({ state: 'loading', entered: false })
    app.sendRequest({
      url: '/api/topic/list', method: 'POST', auth: false, hideLoading: true,
      data: homeCityLists.recommendedParams(this._city),
      success: (res) => {
        const rows = res && res.code == 200 && res.data && Array.isArray(res.data.rows) ? res.data.rows : null
        if (!rows) { this.setData({ state: 'error' }); return }
        const tickets = homeCityLists.rankCityThemes(rows).map(toTicket)
        const lay = layout(tickets.length, 0)
        this._open = 0
        this.setData({ tickets, rows: lay.rows, fits: tickets.map(() => coverFit(0, 0)), height: lay.height, state: tickets.length ? 'ok' : 'empty', entered: this.data.reduced })
        // 先在屏外画一帧,再给 entered 让整摞弹上来(原型 requestAnimationFrame(() => el.classList.add('in')))
        if (!this.data.reduced) this._enterTimer = setTimeout(() => this.setData({ entered: true }), 34)
      },
      fail: () => this.setData({ state: 'error' }),
    })
  },
  onCover(e) {
    const i = Number(e.currentTarget.dataset.i), d = e.detail || {}
    if (Number.isInteger(i)) this.setData({ ['fits[' + i + ']']: coverFit(d.width, d.height) })
  },
  onOpen(e) {
    const i = Number(e.currentTarget.dataset.i)
    if (!Number.isInteger(i) || i === this._open) return
    this._open = i
    const lay = layout(this.data.tickets.length, i)
    this.setData({ rows: lay.rows, height: lay.height })   // audit AU-05:原型 home.js open() 不震(只有弹簧)
  },
  onGo(e) {
    const id = e.currentTarget.dataset.id
    if (!id || this._navigating) return   // audit AU-B5:连点「选择」只压一页
    this._navigating = true
    wx.navigateTo({ url: '/pages/topic/index/index?id=' + id, complete: () => { this._navigating = false } })
  },
})
