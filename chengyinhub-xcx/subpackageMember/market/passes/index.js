// §17.1 / §17.2 / P6 通行证列表。可购买只来自服务端在售目录;订单、礼品只读本人记录。
const app = getApp()
const cyToast = require('../../../utils/toast.js')
const { isBizOk } = require('../../../utils/response-shape.js')
const mv = require('../../utils/market-view.js')
const pp = require('../../utils/platform-pass.js')
const roleGuard = require('../../../utils/roleGuard.js')
const login = require('../../../utils/auth/require-login.js')
const session = require('../../../utils/session/login-reload.js')
const motion = require('../../../utils/motion.js')
const { readReducedMotion } = require('../../../utils/motion-preference.js')

const TABS = [
  { key: 'shop', label: '可购买' },
  { key: 'orders', label: '我的订单' },
  { key: 'gifts', label: '礼品' }
]

function get(url, data) {
  return new Promise((resolve) => {
    app.sendRequest({
      url, method: 'GET', data: data || {}, hideLoading: true, autoErrorToast: false,
      success: (res) => resolve(isBizOk(res) && Array.isArray(res.data) ? res.data : null),
      fail: () => resolve(null)
    })
  })
}

Page({
  data: {
    statusBarHeight: app.globalData.statusBarHeight,
    navBarHeight: app.globalData.navBarHeight,
    tabs: TABS,
    tab: 'shop',
    state: 'loading', // loading | ready | error
    products: [],
    orders: [],
    passOrders: [], // 平台通行证订单(/api/platform-pass/orders);读不到不影响其他订单
    giftsBought: [],
    giftsReceived: [],
    resendReady: {}, // r17-L24:已取回领取链接的礼品 id → true(链接本身只放在 this._resendTokens,不进 data)
    member: null, // l-pass 通行证入口;服务端未开放为 null,不出
    redeemEnabled: false, // 平台兑换码入口:只看服务端开关,关闭/读不到都不出
    pointBalance: null, // r2-store:/api/user/info.point;读不到为 null,整卡不出(不写 0)
    pointShown: 0 // 余额卡上滚动显示的那个数(2026-12-05 弹簧原型 §10);真值仍是 pointBalance
  },
  onLoad(options) {
    const tab = options && TABS.some((t) => t.key === options.tab) ? options.tab : 'shop'
    this.setData({ tab: login.hasSession(app) ? tab : 'shop' })
    if (tab !== 'shop' && !login.hasSession(app)) this.onTab({ detail: { key: tab } })
    this.load()
    this.loadPoints()
    this.loadMember()
    this.loadRedeem()
  },
  loadRedeem() {
    if (!login.hasSession(app)) { this.setData({ redeemEnabled: false }); return }
    const owner = session.identity(app)
    app.sendRequest({
      url: '/api/channel/redeem/status', method: 'GET', hideLoading: true, autoErrorToast: false,
      success: (res) => {
        if (this._unloaded || owner !== session.identity(app)) return
        this.setData({ redeemEnabled: !!(isBizOk(res) && res.data && res.data.platformCodeEnabled === true) })
      }
    })
  },
  goRedeem() {
    if (this._navigating) return
    this._navigating = true
    this._dirty = true
    wx.navigateTo({ url: '/subpackageMember/market/gift/index?mode=code', complete: () => { this._navigating = false } })
  },
  // l-pass:通行证入口只看服务端 enabled;有效期 / 可玩主题数只写服务端给的值
  loadMember() {
    const owner = session.identity(app)
    // l-icons:商家没有通行证(业主 2026-11-11),商家账号不出通行证卡、不出主题库行
    let merchant = false
    try { merchant = !!roleGuard.isMerchantView() } catch (e) { merchant = false }
    if (merchant) { this.setData({ member: null }); return }
    app.sendRequest({
      url: '/api/platform-pass', method: 'GET', hideLoading: true, autoErrorToast: false,
      success: (res) => {
        if (this._unloaded || owner !== session.identity(app)) return
        const d = isBizOk(res) && res.data
        if (!d || d.enabled !== true) { this.setData({ member: null }); return }
        const v = pp.passView(d, '', pp.platformOf(wx))
        // x-fix4 L2-2:没有有效期时把在售方案价格摆在入口上(支付通道不可用也照样列出,不当「暂无在售」)
        const planSide = (v.plans || []).map((c) => c.price).filter(Boolean).join(' · ')
        const side = v.active && v.untilText ? '有效期至 ' + v.untilText : (planSide || (v.count !== null ? v.count + ' 个主题全部可玩' : ''))
        this.setData({ member: { side } })
      }
    })
  },
  goMembership() {
    if (this._navigating) return
    this._navigating = true
    // l-icons:先进钥匙开场(第一次完整版,之后待机循环),「开始」再到通行证页
    this._dirty = true
    wx.navigateTo({ url: '/subpackagePass/reveal/index', complete: () => { this._navigating = false } })
  },
  // r2-store 积分余额卡:只读服务端余额;积分只能挣、不卖,这里不出充值包
  loadPoints() {
    if (!login.hasSession(app)) { this.setData({ pointBalance: null }); return }
    const owner = session.identity(app)
    app.sendRequest({
      url: '/api/user/info', method: 'POST', hideLoading: true, autoErrorToast: false,
      success: (res) => {
        if (owner !== session.identity(app)) return
        const p = isBizOk(res) && res.data ? res.data.point : null
        const next = p !== null && p !== undefined && p !== '' && Number.isFinite(Number(p)) ? Number(p) : null
        this.showPoints(next)
      }
    })
  },
  // 余额滚动累加(utils/motion.js 的 countUp):首次出现从 0 滚到余额,之后变化从旧值滚到新值;
  // 减少动态效果直接给终值。aria-label 与显隐始终读真值 pointBalance,滚动只影响显示。
  showPoints(next) {
    if (this._pointsCountStop) { this._pointsCountStop(); this._pointsCountStop = null }
    const prev = this.data.pointBalance
    if (next === null) { this.setData({ pointBalance: null, pointShown: 0 }); return }
    const from = prev === null ? 0 : this.data.pointShown
    this.setData({ pointBalance: next, pointShown: from })
    if (from === next) return
    this._pointsCountStop = motion.countUp(from, next, (value) => {
      if (this._unloaded) return
      this.setData({ pointShown: value })
    }, { reducedMotion: readReducedMotion() })
  },
  goPoints() {
    if (this._navigating) return
    this._navigating = true
    this._pointsDirty = true
    wx.navigateTo({ url: '/subpackageMember/points-history/index', complete: () => { this._navigating = false } })
  },
  onHide() { this._hidden = true; this._loginContinuationEpoch = (this._loginContinuationEpoch || 0) + 1 },
  onUnload() { this._unloaded = true; this._seq = (this._seq || 0) + 1; if (this._pointsCountStop) { this._pointsCountStop(); this._pointsCountStop = null } },
  // L09-041
  // 回到本页只重读可能变了的:去过买 / 兑换 / 订单页 ⇒ 列表与会员;去过积分页 ⇒ 积分;换号或超过 30 秒 ⇒ 全部。
  // 原来每次回来都并发 7 个请求。
  onShow() {
    this._hidden = false
    if (!this._loaded) return
    const all = this._readOwner !== session.identity(app) || Date.now() - (this._loadedAt || 0) > 30000
    const dirty = this._dirty, pointsDirty = this._pointsDirty
    this._dirty = false; this._pointsDirty = false
    if (all || dirty) { this.load(true); this.loadMember() }
    if (all || dirty || pointsDirty) this.loadPoints()
  },
  onPullDownRefresh() { this.load(true) },
  load(quiet) {
    const owner = session.identity(app), signedIn = login.hasSession(app)
    if (owner !== this._readOwner) {
      this._loaded = false
      if (this._pointsCountStop) { this._pointsCountStop(); this._pointsCountStop = null }
      this.setData({ orders: [], passOrders: [], giftsBought: [], giftsReceived: [], pointBalance: null, pointShown: 0, member: null, tab: signedIn ? this.data.tab : 'shop' })
    }
    this._readOwner = owner
    const seq = (this._seq = (this._seq || 0) + 1)
    if (!quiet) this.setData({ state: 'loading' })
    Promise.all([
      get('/api/marketing/product/list', { limit: 20 }),
      signedIn ? get('/api/marketing/product/orders', { limit: 20 }) : Promise.resolve([]),
      signedIn ? get('/api/marketing/product/gifts/bought', { limit: 20 }) : Promise.resolve([]),
      signedIn ? get('/api/marketing/product/gifts/received', { limit: 20 }) : Promise.resolve([]),
      signedIn ? get('/api/platform-pass/orders', { limit: 20 }) : Promise.resolve([])
    ]).then(([products, orders, bought, received, passOrders]) => {
      if (seq !== this._seq || owner !== session.identity(app)) return
      wx.stopPullDownRefresh()
      // 在售目录读取失败 ⇒ 整页错误,不显示「暂无在售」冒充空
      if (!products || !orders || !bought || !received) {
        if (quiet && this._loaded) { cyToast('刷新失败，稍后再试'); return }
        this.setData({ state: 'error' })
        return
      }
      this._loaded = true
      this._loadedAt = Date.now()
      const cards = products.map(mv.productCard).filter(Boolean)
      const nameById = {}
      cards.forEach((c) => { nameById[c.id] = c.name })
      this.setData({
        state: 'ready',
        // 买家走查 1122:加座只能从原订单发起,不放进「可购买」里让人点进去才发现买不了
        products: cards.filter((c) => !c.isExtraSeat),
        passOrders: (passOrders || []).map(pp.orderRow).filter(Boolean),
        orders: orders.map((o) => mv.orderRow(o, nameById)).filter(Boolean),
        giftsBought: bought.map((g) => mv.giftRow(g, 'bought', nameById)).filter(Boolean),
        giftsReceived: received.map((g) => mv.giftRow(g, 'received', nameById)).filter(Boolean)
      })
    })
  },
  // r17-L24 c8 P2-2:再次发送礼品领取链接。服务端重新算出同一条码(不换码),拿到后这一行变成「发给好友」转发按钮
  onGiftResend(e) {
    const id = e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.giftId
    if (!id || this._resendBusy) return
    this._resendBusy = true
    app.sendRequest({
      url: '/api/marketing/product/gifts/' + encodeURIComponent(id) + '/resend', method: 'POST', hideLoading: false, autoErrorToast: false,
      success: (res) => {
        const token = isBizOk(res) && res.data && res.data.claimToken
        if (!token) { cyToast(mv.claimReasonText(res && res.reasonCode)); return }
        this._resendTokens = Object.assign({}, this._resendTokens, { [id]: token })
        this.setData({ ['resendReady.' + id]: true })
      },
      fail: () => cyToast('网络异常，请重试'),
      complete: () => { this._resendBusy = false }
    })
  },
  onShareAppMessage(res) {
    const id = res && res.target && res.target.dataset && res.target.dataset.giftId
    const token = id && this._resendTokens && this._resendTokens[id]
    if (!token) return { title: '城瘾通行证', path: '/subpackageMember/market/passes/index' }
    const row = (this.data.giftsBought || []).find((g) => g.giftId === String(id))
    return { title: '送你一份「' + ((row && row.name) || '城瘾礼品') + '」', path: '/subpackageMember/market/gift/index?token=' + encodeURIComponent(token) }
  },
  onTab(e) {
    const key = e && e.detail && e.detail.key
    this._privateTabIntent = key
    if (key !== 'shop' && app.ensureLoginFor && !app.ensureLoginFor('登录后查看自己的订单和礼品',
      () => this.onTab(e), { owner: this, target: () => [this._privateTabIntent] })) return
    if (key && key !== this.data.tab) this.setData({ tab: key })
    if (this._readOwner !== session.identity(app)) this.load()
  },
  openProduct(e) {
    const id = e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.id
    if (!id || this._navigating) return
    this._navigating = true
    this._dirty = true
    wx.navigateTo({ url: '/subpackageMember/market/pass/index?id=' + encodeURIComponent(id), complete: () => { this._navigating = false } })
  },
  openPassOrder(e) {
    const no = e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.no
    if (!no || this._navigating) return
    this._navigating = true
    this._dirty = true
    wx.navigateTo({ url: '/subpackageMember/market/pass-order/index?orderNo=' + encodeURIComponent(no), complete: () => { this._navigating = false } })
  },
  // l-after:整页游戏主题库(一行一张俱乐部式卡)
  goLibrary() {
    if (this._navigating) return
    this._navigating = true
    wx.navigateTo({ url: '/subpackageMember/market/library/index', complete: () => { this._navigating = false } })
  },
  goBack() {
    if (getCurrentPages().length > 1) wx.navigateBack()
    else wx.switchTab({ url: '/pages/member/index/index' })
  }
})
