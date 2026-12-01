'use strict'

const app = getApp()
const { recoverReadSession } = require('../../../utils/session/login-reload.js')
const pageMotion = require('../../../utils/page-motion.js')

function identityKey() {
  const gd = app.globalData || {}
  const member = typeof app.getUserID === 'function' ? app.getUserID() : gd.user_id
  const role = typeof app.getUserRole === 'function' ? app.getUserRole() : gd.role
  const type = typeof app.getUserType === 'function' ? app.getUserType() : gd.user_type
  return [member == null ? '' : member, role || '', type == null ? '' : type].join('|')
}

function memberPart(key) {
  const member = String(key == null ? '' : key).split('|')[0]
  return member === '0' ? '' : member
}

function readBalance(raw) {
  const candidate = typeof raw === 'number' || (typeof raw === 'string' && raw.trim() !== '')
  if (!candidate) return null
  const value = Number(raw)
  return Number.isFinite(value) && value >= 0 ? value.toFixed(2) : null
}

/** 余额字段「缺失」:库列可空,新用户/还没收益时后端直接下发 null 或空串 —— 正常数据,不是错误。
 *  ⚠️ 只认缺失;负数/非数字这类坏值仍走 error,不摆伪 ¥0.00(见 readBalance)。 */
function isMissingBalance(raw) {
  return raw === null || raw === undefined || (typeof raw === 'string' && raw.trim() === '')
}

Component({
  properties: {
    theme: { type: String, value: 'player' },
  },
  data: {
    state: 'loading',
    balance: '',
    /* 金额落地进度(page-motion countMoney 写 0→1,数完为 null);模板用 count.wxs money() 按比例显示,balance 保持真值 */
    balanceK: null,
    // 2026-10-28 G-9 Revolut 版:提现 / 明细 / 分析 / 更多;本月收入与我的资产由 cy-earnings-overview 自读
    moreShow: false,
  },
  lifetimes: {
    attached() { this._detached = false; this._hidden = false; this.load(false) },
    detached() {
      this._detached = true
      this._loadToken = (this._loadToken || 0) + 1
      this._clearBalance()
    },
  },
  pageLifetimes: {
    show() {
      const next = identityKey()
      const refresh = this._hidden || this._loadIdentity !== next
      if (memberPart(this._dataIdentity) && memberPart(this._dataIdentity) !== memberPart(next)) this._clearBalance()
      this._hidden = false
      if (refresh) this.load(true)
    },
    hide() {
      this._hidden = true
      this._loadToken = (this._loadToken || 0) + 1
      const stopCount = this._pmCounters && this._pmCounters.balanceK
      if (stopCount) stopCount()
      if (memberPart(this._dataIdentity) && memberPart(this._dataIdentity) !== memberPart(identityKey())) this._clearBalance()
      else if (this.data.balanceK != null) this.setData({ balanceK: null })
    },
  },
  methods: {
    _clearBalance() {
      const stopCount = this._pmCounters && this._pmCounters.balanceK
      if (stopCount) stopCount()
      this._dataIdentity = null
      this.setData({ balance: '', balanceK: null })
    },
    _keepsBalance(nextIdentity) {
      const member = memberPart(nextIdentity == null ? identityKey() : nextIdentity)
      if (!member || this.data.state !== 'ready') return false
      if (this.data.balance === '' || this.data.balance == null) return false
      return memberPart(this._dataIdentity) === member
    },
    _applyFailure(res, statusCode) {
      if (this._keepsBalance(identityKey())) return
      if (memberPart(this._dataIdentity) !== memberPart(identityKey())) this._clearBalance()
      this.setData({ state: this._readFailureState(res, statusCode) })
    },
    _recoverReadSession(res, statusCode, token) {
      if (this._detached || token !== this._loadToken) return false
      return recoverReadSession(this, app, res, function (anonymous) {
        this._loadToken++; this._clearBalance(); this.setData({ state: anonymous ? 'login' : 'loading' })
      }, () => this.load(true), statusCode)
    },
    _acceptRead(token) {
      if (!Number.isInteger(token) || token !== this._loadToken || this._detached || this._hidden) {
        if (!this._detached && memberPart(this._dataIdentity) && memberPart(this._dataIdentity) !== memberPart(identityKey())) this._clearBalance()
        return false
      }
      const current = identityKey()
      if (current === this._loadIdentity) return true
      const previousMember = memberPart(this._loadIdentity)
      const currentMember = memberPart(current)
      this._loadToken += 1
      if (previousMember && previousMember === currentMember && this._keepsBalance(current)) return false
      // 1130 P1:同一成员只是 role/user_type 晚到(登录后角色异步落地),不是换号 —— 丢弃旧结果并按新身份重读,
      // 不落 error(之前在这里落 error 且不重发,商家收益页整页停在错误态)。
      if (previousMember && previousMember === currentMember) { this.load(true); return false }
      this._clearBalance()
      this.setData({ state: 'error' })
      if (!previousMember && currentMember) this.load(true)
      return false
    },
    _hasCurrentBalance() {
      if (this._detached || this._hidden) return false
      if (this._dataIdentity !== identityKey()) {
        if (this._dataIdentity != null) {
          // 同一成员只是角色晚到:按新身份重读,不当换号落 error
          if (memberPart(this._dataIdentity) && memberPart(this._dataIdentity) === memberPart(identityKey())) { this.load(true); return false }
          this._loadToken = (this._loadToken || 0) + 1
          this._clearBalance()
          this.setData({ state: 'error' })
        }
        return false
      }
      return this.data.state === 'ready'
    },
    load(forceRemote) {
      const token = (this._loadToken || 0) + 1
      this._loadToken = token
      const next = identityKey()
      const keep = this._keepsBalance(next)
      this._loadIdentity = next
      const stopCount = this._pmCounters && this._pmCounters.balanceK
      if (stopCount) stopCount()
      if (!keep) {
        this._clearBalance()
        this.setData({ state: 'loading' })
      } else if (this.data.balanceK != null) this.setData({ balanceK: null })
      const userInfo = (app.globalData || {}).userInfo
      const member = memberPart(next)
      if (!member) { this.setData({ state: 'login' }); return }
      const ownedCache = userInfo && Number(member) > 0 && String(userInfo.id) === member
      const cached = !forceRemote && ownedCache ? readBalance(userInfo.balance) : null
      if (cached !== null && cached !== false) {
        this._showBalance(cached, token)
        return
      }
      app.sendRequest({
        hideLoading: true,
        silentError: true,
        url: '/api/user/info',
        method: 'POST',
        data: { member_id: app.getUserID() },
        success: (res) => {
          if (!this._acceptRead(token)) return
          // balance=null/空串是「新用户 / 商家还没有收益」的正常数据(ApiUmsMemberController 的
          // balance 列可空,直接下发 null),按 0.00 展示;只有请求真的失败(非 200 / 无 data)
          // 或余额是坏值,才进错误态。
          if (!res || res.code != '200' || !res.data) { this._applyFailure(res); return }
          const balance = readBalance(res.data.balance)
          if (balance !== null) this._showBalance(balance, token)
          else if (isMissingBalance(res.data.balance)) this._showBalance('0.00', token)
          else this._applyFailure(res)
        },
        fail: (res, statusCode) => { if (!this._recoverReadSession(res, statusCode, token) && this._acceptRead(token)) this._applyFailure(res, statusCode) },
        successStatusAbnormal: (res, statusCode) => { if (!this._recoverReadSession(res, statusCode, token) && this._acceptRead(token)) this._applyFailure(res, statusCode) },
      })
    },
    /* 金额落定:共用件 countMoney 慢-快-慢落地(1300ms,与商家首页累计收入一致);只写进度 balanceK,
     * 显示 = 真值 × 进度。隐藏只停表,同成员刷新保留屏上金额;换成员才清空真值。减动效 / 非正数直接落定。 */
    _showBalance(balance, token) {
      if (!this._acceptRead(token)) return
      this._dataIdentity = this._loadIdentity
      this.setData({ state: 'ready', balance, balanceK: null })
      if (Number(balance) > 0) pageMotion.countMoney(this, 'balanceK')
    },
    openAnalysis() { if (!this._hasCurrentBalance()) return; wx.navigateTo({ url: '/subpackageA/pages/assetcenter/analysis/index' + (this.data.theme === 'merchant' ? '?theme=merchant' : '') }) },
    openMore() { if (this._hasCurrentBalance()) this.setData({ moreShow: true }) },
    closeMore() { this.setData({ moreShow: false }) },
    openPayoutReceiver() { if (!this._hasCurrentBalance()) return; this.setData({ moreShow: false }); wx.navigateTo({ url: '/pages/club/payout-receiver/index?mine=1' }) },
    openClubSettlement() { if (!this._hasCurrentBalance()) return; this.setData({ moreShow: false }); wx.navigateTo({ url: '/pages/club/settlement/index?mine=1' }) },
    openSettlement() { if (!this._hasCurrentBalance()) return; this.setData({ moreShow: false }); wx.navigateTo({ url: '/pages/merchant/ledger/index?view=settlement' }) },
    _readFailureState(res, statusCode) {
      const code = Number(statusCode || res && (res.code || res.statusCode))
      return code === 401 ? 'login' : code === 403 ? 'permission' : 'error'
    },
    refresh() {
      if (this.data.state !== 'login') { this.load(true); return }
      if (this._loginPending) return
      this._loginPending = true
      const member = identityKey().split('|')[0]
      const login = member && member !== '0' && typeof app.reLogin === 'function' ? app.reLogin()
        : typeof app.firstLogin === 'function' ? app.firstLogin() : null
      Promise.resolve(login).then(result => {
        this._loginPending = false
        if (!this._detached && !this._hidden && app.getUserID && app.getUserID() && !(result && result.ok === false)) this.load(true)
      }).catch(() => { this._loginPending = false })
    },
    // 2026-08-11 用户裁决:收益明细放到页面上,不再开弹层
    openIncomeDetail() { if (!this._hasCurrentBalance()) return; wx.navigateTo({ url: '/subpackageA/pages/assetcenter/income-detail/income-detail' + (this.data.theme === 'merchant' ? '?theme=merchant' : '') }) },
    openWithdrawHistory() { if (!this._hasCurrentBalance()) return; this.triggerEvent('open', { id: 'member-withdraw-history' }) },
    // L09-130
    // 业主默认 A:提现能力闸只在拥有弹窗的宿主里判(收益页 openWithdrawSheet / 深链宿主 openWithdrawCs),组件不再预检一遍
    openWithdraw() {
      if (!this._hasCurrentBalance()) return
      this.triggerEvent('open', { id: 'member-withdraw' })
    },
    openInvite() { if (!this._hasCurrentBalance()) return; this.triggerEvent('open', { id: 'member-invite-history' }) },
    goPublish() { if (!this._hasCurrentBalance()) return; wx.switchTab({ url: '/pages/template/index' }) },
  },
})
