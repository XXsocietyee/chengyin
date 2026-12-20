// 账户收益 · 分析:近 6 个月收入 / 提现的柱图 + 本月收入来源。只读余额流水,不新增接口。
const app = getApp()
const earningsView = require('../../../utils/earnings-view.js')
const roleGuard = require('../../../../utils/roleGuard.js')
const { WITHDRAW_RULES } = require('../../../../utils/withdraw-cs.js')
const { isLoginRequired, retryLogin } = require('../../../../utils/session/login-reload.js')

function asWithdraw(rows) {
  // 提现 = eventType 3 的支出;换成「收入」形状复用同一套按月聚合
  return (rows || []).filter((r) => r && Number(r.eventType) === 3 && Number(r.changeType) === 2)
    .map((r) => Object.assign({}, r, { changeType: 1 }))
}

Page({
  data: {
    statusBarHeight: (app.globalData || {}).statusBarHeight || 20,
    navBarHeight: (app.globalData || {}).navBarHeight || 44,
    merchantView: false,
    mode: 'income',
    state: 'loading',
    series: [],
    current: { label: '', totalText: '0.00' },
    sources: [],
    rules: WITHDRAW_RULES,
    quotaDetail: ['「可提现」余额可全部提取，无最低金额。', '活动结束 14 天后转为可提现；客诉补偿到账 48 小时后可提现。'],
    quotaShow: false,
  },
  onLoad(options) {
    // PG-037:没带 theme 参数的商家入口按身份兜底(同 earnings)
    this.setData({ merchantView: !!(options && options.theme === 'merchant') || roleGuard.isMerchantView() })
    this.load()
  },
  onUnload() { this._token = (this._token || 0) + 1 },
  onShow() {
    if (this._owner !== undefined && this._owner !== String(app.getUserID && app.getUserID() || '')) this.load()
  },
  onLogin() { retryLogin(this, app, this.load) },
  goBack() { wx.navigateBack({ fail: () => wx.redirectTo({ url: '/subpackageA/pages/assetcenter/earnings/index' }) }) },
  openQuota() { this.setData({ quotaShow: true }) },
  closeQuota() { this.setData({ quotaShow: false }) },
  switchMode(e) {
    const mode = e.currentTarget.dataset.mode
    if (mode === this.data.mode) return
    this.setData({ mode })
    this._render()
  },
  load() {
    const token = this._token = (this._token || 0) + 1
    const owner = this._owner = String(app.getUserID && app.getUserID() || '')
    const current = () => token === this._token && owner === String(app.getUserID && app.getUserID() || '')
    this._rows = null
    this.setData({ state: 'loading', series: [], sources: [], current: { label: '', totalText: '0.00' } })
    const rows = [], ids = new Set()
    let total = null
    // 这条接口固定带 includeExternalClubIncome,SQL 是 order by create_time desc, id desc。
    // 近 6 个月与 monthlySeries 同一窗口。只有读到的流水一直是新的在前,并且这一页整页都早于窗口,
    // 后面才会更早,才停。时间读不出,或后面出现更晚的一条,就不猜顺序,继续翻完。
    const now = new Date()
    const windowStart = new Date(now.getFullYear(), now.getMonth() - 5, 1).getTime()
    const timeOf = (row) => {
      const value = row && row.createTime
      if (value == null || value === '') return null
      const parsed = value instanceof Date ? value : new Date(String(value).replace(/-/g, '/'))
      const time = parsed.getTime()
      return isNaN(time) ? null : time
    }
    let newestFirst = true
    let previousTime = null
    const finish = () => {
      this._rows = rows
      this.setData({ state: 'ready' })
      this._render()
    }
    // PG-038:401/会话失效(code 2)/无会话落登录态,其余失败才是加载失败
    const fail = (res, statusCode) => { if (current()) this.setData({ state: isLoginRequired(app, res, statusCode) ? 'login' : 'error' }) }
    const readPage = (pageNum) => app.sendRequest({
      url: '/api/user/balance/list', method: 'POST', data: { pageNum, pageSize: 200 }, hideLoading: true, autoErrorToast: false,
      success: (res) => {
        if (!current()) return
        const data = res && res.code == '200' ? res.data : null
        const page = data && data.rows
        const count = data && Number(data.total)
        if (res && res.code != '200' && isLoginRequired(app, res)) { fail(res); return }
        if (!Array.isArray(page) || data.total == null || !Number.isSafeInteger(count) || count < 0
            || total !== null && total !== count || !page.length && rows.length < count) { if (current()) this.setData({ state: 'error' }); return }
        total = count
        for (const row of page) {
          const id = row && String(row.id || '')
          if (!id || ids.has(id)) { if (current()) this.setData({ state: 'error' }); return }
          ids.add(id); rows.push(row)
        }
        if (rows.length > total) { if (current()) this.setData({ state: 'error' }); return }
        if (newestFirst) {
          for (const row of page) {
            const time = timeOf(row)
            if (time == null || (previousTime != null && time > previousTime)) { newestFirst = false; break }
            previousTime = time
          }
        }
        const pageOlder = page.length > 0 && page.every((row) => {
          const time = timeOf(row)
          return time != null && time < windowStart
        })
        if (newestFirst && pageOlder) {
          rows.splice(rows.length - page.length, page.length)
          finish()
          return
        }
        if (rows.length < total) { readPage(pageNum + 1); return }
        finish()
      },
      fail,
      successStatusAbnormal: fail,
    })
    readPage(1)
  },
  _render() {
    if (this.data.state !== 'ready' || !Array.isArray(this._rows)) return
    const now = new Date()
    const rows = this.data.mode === 'income' ? this._rows : asWithdraw(this._rows)
    const series = earningsView.monthlySeries(rows, now, 6)
    this.setData({
      state: 'ready',
      series,
      current: series[series.length - 1] || { label: '', totalText: '0.00' },
      sources: this.data.mode === 'income' ? earningsView.sourceBreakdown(this._rows, now) : [],
    })
  },
})
