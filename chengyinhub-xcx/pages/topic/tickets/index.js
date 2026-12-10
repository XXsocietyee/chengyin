// 主题票夹(xfer-20261207 HOME,原型 home.js showHome 1:1):本城编辑精选的主题叠成一摞票,点票条展开,「选择」进主题页开始。
// 数据与首页编辑精选同源(/api/topic/list + home-city-lists 的城市口径),这里不另起推荐规则。
// 进场:整摞从屏幕下方 900px 处逐张(45ms 一张)弹上来,与原型 .tkh:not(.in) → .tkh.in 相同;减少动态效果时直接到位。
const { attach } = require('../../../utils/i18n.js')
const I18N_NS = require('../i18n/topic.js')
const app = getApp()
const homeCityLists = require('../../../utils/index/home-city-lists.js')
const { readReducedMotion } = require('../../../utils/motion-preference.js')
const { toTicket, withInfo, layout, coverFit } = require('../utils/ticket-stack.js')
const INFO_WAIT_MS = 2500   // 等详情补外观名 / 章数的上限;到点先把票夹亮出来,晚到的再补进票面

Page({
  data: { tickets: [], rows: [], fits: [], height: 0, state: 'loading', reduced: false, entered: false },
  onLoad(options) {
    attach(this, I18N_NS)
    this._city = decodeURIComponent((options && options.city) || '')
    this._open = 0
    this.setData({ reduced: !!readReducedMotion() })
    this.load()
  },
  onUnload() { this._gone = true; clearTimeout(this._enterTimer); clearTimeout(this._infoTimer) },
  load() {
    this.setData({ state: 'loading', entered: false })
    app.sendRequest({
      url: '/api/topic/list', method: 'POST', auth: false, hideLoading: true,
      data: homeCityLists.recommendedParams(this._city),
      success: (res) => {
        const rows = res && res.code == 200 && res.data && Array.isArray(res.data.rows) ? res.data.rows : null
        if (!rows) { this.setData({ state: 'error' }); return }
        const tickets = homeCityLists.rankCityThemes(rows).map(toTicket)
        if (!tickets.length) { this.setData({ tickets: [], state: 'empty' }); return }
        // 原型票面要外观名和章数(home.js:21-23)。新后端的列表行自带(toTicket 已补好,faced);后端还没发版时才每张票读一次公开详情,齐了(或 2.5s)再亮票夹
        const seq = this._seq = (this._seq || 0) + 1
        const need = tickets.map((t, i) => (t.faced ? -1 : i)).filter((i) => i >= 0)
        let left = need.length, shown = false
        const show = () => {
          if (shown || this._gone || seq !== this._seq) return
          shown = true; clearTimeout(this._infoTimer)
          const lay = layout(tickets.length, 0)
          this._open = 0
          this.setData({ tickets, rows: lay.rows, fits: tickets.map(() => coverFit(0, 0)), height: lay.height, state: 'ok', entered: this.data.reduced })
          // 先在屏外画一帧,再给 entered 让整摞弹上来(原型 requestAnimationFrame(() => el.classList.add('in')))
          if (!this.data.reduced) this._enterTimer = setTimeout(() => this.setData({ entered: true }), 34)
        }
        if (!need.length) { show(); return }
        need.forEach((i) => app.sendRequest({
          url: '/api/topic/info-to-user', method: 'POST', auth: false, hideLoading: true, data: { id: tickets[i].id },
          fail: () => {},   // 读不到就保持只有城市 / 分钟 / 公里的票面,不弹错(票夹本身已经可用)
          success: (r) => {
            if (this._gone || seq !== this._seq || !r || r.code != 200 || !r.data) return
            tickets[i] = withInfo(tickets[i], r.data)
            if (shown) this.setData({ ['tickets[' + i + ']']: tickets[i] })
          },
          complete: () => { if (--left <= 0) show() },
        }))
        this._infoTimer = setTimeout(show, INFO_WAIT_MS)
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
