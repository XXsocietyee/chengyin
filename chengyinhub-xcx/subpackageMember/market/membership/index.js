// l-pass 通行证页(原型 ps-pass / ps-success)。套餐、有效期、可玩主题数、渠道全部来自 GET /api/platform-pass;
// 开通只认服务端订单 PAID;成功动效只在 PAID 后出现。安卓 / iOS 只走虚拟支付(见 utils/platform-pass)。
const app = getApp()
const cyToast = require('../../../utils/toast.js')
const { isBizOk } = require('../../../utils/response-shape.js')
const { readReducedMotion } = require('../../../utils/motion-preference.js')
const pp = require('../../utils/platform-pass.js')
const payFlow = require('../../utils/platform-pass-pay.js')
const roleGuard = require('../../../utils/roleGuard.js')
const session = require('../../../utils/session/login-reload.js')

const login = require('../../../utils/auth/require-login.js')
const mv = require('../../utils/market-view.js')
const analytics = require('../../../utils/analytics.js')
const entryFrom = require('../../../utils/entry-from.js')
const rows = (res) => (isBizOk(res) && Array.isArray(res.data) ? res.data : null)

const REVEAL = '/subpackagePass/reveal/index'
const PASS_ORDER = '/subpackageMember/market/pass-order/index'

function request(opts) {
  return new Promise((resolve, reject) => {
    app.sendRequest(Object.assign({ hideLoading: true, autoErrorToast: false, header: { 'content-type': 'application/json' } }, opts, {
      success: (res) => resolve(res),
      successStatusAbnormal: (res) => resolve(res),
      fail: (e) => reject(e)
    }))
  })
}

function get(url, data) {
  return new Promise((resolve) => {
    app.sendRequest({
      url, method: 'GET', data: data || {}, hideLoading: true, autoErrorToast: false,
      success: (res) => resolve(res),
      successStatusAbnormal: (res) => resolve(res),
      fail: () => resolve(null)
    })
  })
}

Page({
  data: {
    statusBarHeight: app.globalData.statusBarHeight,
    navBarHeight: app.globalData.navBarHeight,
    state: 'loading',
    keyReady: false,
    covers: [],
    coverError: false,
    page: 0,
    holder: '',
    cardNo: '',
    sheet: '',
    arrived: false,
    settled: false,
    period: 0,
    redeemEnabled: false,
    market: 'loading',
    products: [], orders: [], passOrders: [], giftsBought: [], giftsReceived: [],
    view: { enabled: false },
    buying: false,
    buyError: '',
    agreed: false,
    agreeAlert: false,
    reduced: false
  },
  onLoad(options) {
    this._from = entryFrom()
    this._fromReveal = !!(options && options.arrived === '1')
    let reduced = false
    try { reduced = !!readReducedMotion() } catch (e) { reduced = false }
    this.setData({ reduced })
    this._platform = pp.platformOf(wx)
    // 设备是否支持虚拟支付按真实能力判断;不支持时页面给原因,不退回普通支付
    try { this._canVirtual = !!(wx.canIUse && wx.canIUse('requestVirtualPayment')) } catch (e) { this._canVirtual = false }
    // l-icons:商家没有通行证(业主 2026-11-11),商家账号进来只给一句原因,不读套餐、不出购买
    let merchant = false
    try { merchant = !!roleGuard.isMerchantView() } catch (e) { merchant = false }
    if (merchant) { this.setData({ state: 'merchant' }); return }
    this.load()
  },
  onHide() {
    clearTimeout(this._autoOpen)
    this._hidden = true
    this._loginContinuationEpoch = (this._loginContinuationEpoch || 0) + 1
  },
  onUnload() {
    this._unloaded = true
    clearTimeout(this._landing)
    clearTimeout(this._autoOpen)
    if (this._payTask) this._payTask.cancel()
  },
  // L09-102
  // 「确认中」时去订单页付完回来,要重读开通状态,别还顶着「未开通」和旧的确认中提示
  onShow() {
    this._hidden = false
    if (this._readOwner && this._readOwner !== session.identity(app)) {
      this._confirmOrderNo = ''
      this.setData({ sheet: '', agreed: false, agreeAlert: false, buyError: '', products: [], orders: [], passOrders: [], giftsBought: [], giftsReceived: [] })
      this.load()
      return
    }
    if (!this._overview) return
    if (this._dirty) {
      this._dirty = false
      if (this.data.sheet === 'orders' || this.data.sheet === 'gifts') this.loadMarket()
    }
    if (this._confirmOrderNo && !this.data.buying) { this._confirmOrderNo = ''; this.setData({ buyError: '' }); this.load() }
  },
  load() {
    const owner = this._readOwner = session.identity(app)
    this._overview = null
    const seq = (this._seq = (this._seq || 0) + 1)
    clearTimeout(this._autoOpen)
    clearTimeout(this._landing)
    this.setData({ state: 'loading', view: { enabled: false }, page: 0, covers: [], coverError: false, keyReady: false, holder: '', cardNo: '', arrived: false, redeemEnabled: false })
    const current = () => seq === this._seq && !this._unloaded && owner === session.identity(app)
    if (login.hasSession(app)) {
      get('/api/channel/redeem/status').then((res) => {
        if (current() && isBizOk(res) && res.data && res.data.platformCodeEnabled === true) this.setData({ redeemEnabled: true })
      })
    }
    get('/api/platform-pass', { library: true, limit: 100 }).then((ov) => {
      if (!current()) return
      if (!isBizOk(ov) || !ov.data) { this.setData({ state: 'error' }); return }
      this._overview = ov.data
      const view = pp.passView(ov.data, '', this._platform, this._canVirtual)
      const holding = ov.data.holding || {}
      const arrived = !!(view.active && this._fromReveal)
      this._fromReveal = false
      this.setData({
        state: 'ready', view, arrived, settled: this.data.reduced,
        period: view.active ? (view.card.progress ? view.card.progress.total : 0) : view.days || 0,
        agreed: false, agreeAlert: false,
        holder: view.active && app.getNickname ? app.getNickname() || '' : '',
        cardNo: view.active && holding.cardNo ? String(holding.cardNo) : ''
      })
      if (!view.enabled) return
      if (view.active) this.loadCovered()
      else {
        this.showCovers(ov.data.library, false)
        // 这一页就是通行证的结算页:没开通的人看到它才算打开结算,一次进页只记一次
        if (!this._openTracked) { this._openTracked = true; this._trackBuy('checkout_open') }
      }
      if (arrived && !this.data.reduced) {
        this._landing = setTimeout(() => { if (current()) this.setData({ settled: true }) }, 90)
      }
      if (arrived && !this._hidden) {
        this._autoOpen = setTimeout(() => {
          if (current() && !this._hidden && !this.data.sheet) this.openBenefits()
        }, this.data.reduced ? 600 : 3400)
      }
    })
  },
  // 游客只看通行证包含范围。持证后还要确定该主题此刻确实对本人免费。
  loadCovered() {
    const seq = this._seq
    get('/api/platform-pass/library', { limit: 100 }).then((res) => {
      if (seq !== this._seq || this._unloaded || this._readOwner !== session.identity(app)) return
      this.showCovers(isBizOk(res) && res.data, true)
    })
  },
  showCovers(library, active) {
    const list = library && Array.isArray(library.rows) ? library.rows : null
    const covers = (list || []).filter(r => r && r.passIncluded === true && (!active || r.passCovered === true))
      .map(pp.libraryRow).filter(Boolean).slice(0, 12)
    this.setData({ covers, coverError: !list })
  },
  retryCovers() {
    if (this.data.view.active) this.loadCovered()
    else this.load()
  },
  keyLoaded() { this.setData({ keyReady: true }) },
  onSlide(e) { this.setData({ page: e.detail.current }) },
  flip() { this.setData({ page: this.data.page ? 0 : 1 }) },
  openBenefits() {
    clearTimeout(this._autoOpen)
    this.setData({ sheet: 'benefits' })
  },
  openSheet(e) {
    clearTimeout(this._autoOpen)
    const sheet = e.currentTarget.dataset.sheet
    if (sheet === 'orders' && app.ensureLoginFor && !app.ensureLoginFor('登录后查看自己的订单', () => this.openSheet(e), { owner: this, target: () => [sheet] })) return
    this.setData({ sheet })
    if (sheet === 'orders' || sheet === 'gifts') this.loadMarket()
  },
  closeSheet() { this.setData({ sheet: '' }) },
  goRedeem() {
    if (!this.data.redeemEnabled || this._navigating) return
    this._navigating = true
    wx.navigateTo({ url: '/subpackageMember/market/gift/index?mode=code', complete: () => { this._navigating = false } })
  },
  openProduct(e) {
    const id = e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.id
    if (!id || this._navigating) return
    this._navigating = true
    this._dirty = true
    wx.navigateTo({ url: '/subpackageMember/market/pass/index?id=' + encodeURIComponent(id), complete: () => { this._navigating = false } })
  },
  // 在售商品只来自服务端目录；订单、礼品只读当前账号。
  loadMarket() {
    const owner = session.identity(app), signedIn = login.hasSession(app)
    const seq = (this._mseq = (this._mseq || 0) + 1)
    this.setData({ market: 'loading' })
    const mine = (type, read) => (signedIn && this.data.sheet === type ? read() : Promise.resolve({ code: 200, data: [] }))
    Promise.all([
      get('/api/marketing/product/list', { limit: 20 }),
      mine('orders', () => get('/api/marketing/product/orders', { limit: 20 })),
      mine('gifts', () => get('/api/marketing/product/gifts/bought', { limit: 20 })),
      mine('gifts', () => get('/api/marketing/product/gifts/received', { limit: 20 })),
      mine('orders', () => get('/api/platform-pass/orders', { limit: 20 }))
    ]).then((res) => {
      if (seq !== this._mseq || this._unloaded || owner !== session.identity(app)) return
      const [products, orders, bought, received, passOrders] = res.map(rows)
      // 读取失败 ⇒ 失败态,不显示「暂无」冒充空
      if (!products || (this.data.sheet === 'orders' ? (!orders || !passOrders) : (!bought || !received))) { this.setData({ market: 'error' }); return }
      const cards = products.map(mv.productCard).filter(Boolean)
      const nameById = {}
      cards.forEach((c) => { nameById[c.id] = c.name })
      this.setData({
        market: 'ready',
        // 买家走查 1122:加座只能从原订单发起,不放进在售里让人点进去才发现买不了
        products: cards.filter((c) => !c.isExtraSeat),
        passOrders: (passOrders || []).map(pp.orderRow).filter(Boolean),
        orders: orders.map((o) => mv.orderRow(o, nameById)).filter(Boolean),
        giftsBought: bought.map((g) => mv.giftRow(g, 'bought', nameById)).filter(Boolean),
        giftsReceived: received.map((g) => mv.giftRow(g, 'received', nameById)).filter(Boolean)
      })
    })
  },

  onPlan(e) {
    const code = e.currentTarget.dataset.code
    if (this.data.buying || this.data.view.selected === code || !this._overview) return
    const view = pp.passView(this._overview, code, this._platform, this._canVirtual)
    if (view.selected !== code) return
    this._confirmOrderNo = ''
    this.setData({ view, period: view.active ? this.data.period : view.days, agreed: false, agreeAlert: false, buyError: '' })
  },
  // 通行证购买过程:from = 从哪一页进来的;成交仍以服务端订单为准
  _trackBuy(name, properties) {
    const props = Object.assign({}, properties)
    if (this._from) props.from = this._from
    analytics.track(name, { bizType: 'platform_pass', properties: props })
  },
  onAgree(e) {
    const checked = !!(e && e.detail && e.detail.checked)
    this.setData({ agreed: checked, agreeAlert: false })
  },
  onBuy() {
    if (app.ensureLoginFor && !app.ensureLoginFor('checkout', () => this.onBuy(), { owner: this, target: () => [this.data.view && this.data.view.selected, this.data.view && this.data.view.channel] })) return
    // OR-024:没同意须知先高亮同意行,不发起开通
    if (!this.data.agreed) { this.setData({ agreeAlert: true }); return }
    if (this._readOwner !== session.identity(app)) { this.load(); return }
    const v = this.data.view
    if (this.data.buying || !v || v.buyOff || !v.channel) return
    this.setData({ buying: true, buyError: '' })
    this._confirmOrderNo = ''
    // 同一次购买意图(套餐不变)重试沿用同一个 requestId,服务端按它幂等,不会重复下单
    if (!this._intent || this._intent.plan !== v.selected || this._intent.owner !== session.memberId(app)) this._intent = { plan: v.selected, requestId: payFlow.newRequestId(), owner: session.memberId(app) }
    this._trackBuy('pay_start', { channel: 'xpay', plan: v.selected })
    const task = payFlow.purchase({ request, wx }, v.selected, v.channel, { requestId: this._intent.requestId, priceFen: v.priceFen, validDays: v.days })
    this._payTask = task
    task.then((r) => {
      if (r.state === 'paid') this._trackBuy('pass_purchase', { plan: v.selected, orderNo: r.orderNo })
      else if (r.state === 'cancelled') this._trackBuy('pay_cancel', { reason: 'user_cancel' })
      else if (r.state === 'failed') this._trackBuy('pay_fail', { reason: 'failed' })
      if (this._unloaded) return
      this.setData({ buying: false })
      if (this._readOwner !== session.identity(app)) { this.load(); return }
      if (r.state === 'paid') { this._intent = null; this._celebrate(r.order); return }
      // 取消支付只是这次没付:不动已有会员,订单留在我的订单里
      if (r.state === 'cancelled') { cyToast(pp.WORDS.PAY_CANCELLED); return }
      if (r.state === 'pending') {
        this._confirmOrderNo = r.orderNo || ''
        this.setData({ buyError: pp.WORDS.CONFIRMING })
        return
      }
      this.setData({ buyError: r.message || '开通失败，请稍后再试' })
    })
  },
  /** 确认中 → 回到同一张订单继续查 */
  goOrder(e) {
    const no = (e && e.currentTarget && e.currentTarget.dataset.no) || this._confirmOrderNo
    if (!no || this._navigating) return
    this._navigating = true
    this._dirty = true
    wx.navigateTo({ url: PASS_ORDER + '?orderNo=' + encodeURIComponent(no), complete: () => { this._navigating = false } })
  },
  /** 开通成功(服务端订单 PAID):去钥匙开场页播完整版(l-icons,proto ps-key),文案里的数字只带服务端给过的值 */
  _celebrate(order) {
    const untilText = pp.dateText(order && order.validTo)
    const count = this.data.view && this.data.view.count !== null && this.data.view.count !== undefined ? String(this.data.view.count) : ''
    const q = ['mode=paid']
    if (/^\d+$/.test(count)) q.push('count=' + count)
    if (untilText) q.push('until=' + encodeURIComponent(untilText))
    wx.redirectTo({ url: REVEAL + '?' + q.join('&'), fail: () => { this.load() } })
  },
  openTopic(e) {
    const id = e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.id
    if (!id || this._navigating) return
    this._navigating = true
    wx.navigateTo({ url: '/pages/topic/index/index?id=' + encodeURIComponent(id), complete: () => { this._navigating = false } })
  },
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
