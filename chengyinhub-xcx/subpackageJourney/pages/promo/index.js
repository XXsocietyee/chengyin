const api = require('../../utils/journey-api.js')
const view = require('../../utils/journey-view.js')
const { memberId } = require('../../../utils/session/login-reload.js')
const { isTrustedAssetUrl } = require('../../../utils/config.js')
const toast = require('../../../utils/toast.js')
const modal = require('../../../utils/modal.js')
const { ALBUM_SAVE, classifyAlbumSaveError } = require('../../../utils/album-save-outcome.js')
const { readReducedMotion } = require('../../../utils/motion-preference.js')
const app = getApp()

Page({
  data: {
    state: 'loading', stateKind: 'loading', stateTitle: '加载中', stateCta: '', promo: null, rule: '',
    panel: '', tab: 0, earned: '', qr: '', qrBusy: false, saving: false, privacyGateShow: false, me: '', tabs: ['邀请', '成交', '链接', '收益', '规则']
  },
  onLoad() { this.load() },
  onShow() {
    this._hidden = false
    if (this._owner !== memberId(app)) this.load()
  },
  onHide() { this._hidden = true },
  showPrivacyGate() { this.setData({ privacyGateShow: true }) },
  onPrivacyGateSettled() { this.setData({ privacyGateShow: false }) },
  onUnload() { this._gone = true },
  onPullDownRefresh() { this.load().finally(() => wx.stopPullDownRefresh()) },
  _current(epoch) {
    return !this._gone && epoch === this._epoch && !!this._owner && this._owner === memberId(app)
  },
  load() {
    const epoch = this._epoch = (this._epoch || 0) + 1
    this._owner = memberId(app)
    this.setData({ state: 'loading', stateKind: 'loading', stateTitle: '加载中', stateCta: '', promo: null, rule: '',
      panel: '', tab: 0, earned: '', qr: '', qrBusy: false, saving: false, me: '' })
    if (!this._owner) { this._fail(true); return Promise.resolve() }
    return Promise.all([api.affiliate(app), api.inviteRules(app)]).then(([res, rules]) => {
      if (!this._current(epoch)) return
      const promo = api.ok(res) && view.affiliateView(res.data)
      if (!promo) { this._fail(res && (res.httpStatus === 401 || Number(res.code) === 401)); return }
      const active = api.ok(rules) && Array.isArray(rules.data) && rules.data.filter(r =>
        r && Number(r.eventType) === 5 && Number(r.status) === 1 && (r.delFlag == null || Number(r.delFlag) === 0))
      const value = active && active.length === 1 && Number(active[0].value)
      const rule = value > 0 && Number.isFinite(value) ? String(value) : ''
      this.setData({ state: 'ready', promo, rule, me: (app.getNickname && app.getNickname()) || '我', flat: readReducedMotion(wx) },
        // 首帧带着倾斜渲染完再放平，入场过渡才有起点；减少动态时一开始就是平的。
        () => this.setData({ flat: true }))
    })
  },
  _fail(auth) {
    this.setData({ state: auth ? 'auth' : 'error', stateKind: auth ? 'no-permission' : 'data',
      stateTitle: auth ? '登录后查看邀请与收益' : '收益暂未加载', stateCta: auth ? '登录' : '重新加载' })
  },
  onStateCta() {
    if (this.data.state !== 'auth') return this.load()
    app.requireLogin({ reason: '登录后查看邀请与收益' }).then(ok => { if (ok && !this._gone) this.load() })
  },
  openPanel(e) {
    if (!this._current(this._epoch)) { this.load(); return }
    const panel = e.currentTarget.dataset.panel
    this.setData({ panel, tab: 0 })
    if (panel === 'poster') this.loadCode()
  },
  closePanel() { this.setData({ panel: '', qr: '' }) },
  switchTab(e) { this.setData({ tab: Number(e.currentTarget.dataset.tab) }) },
  onSummary(e) { if (this._current(this._epoch)) this.setData({ earned: e.detail.earned }) },
  loadCode() {
    const epoch = this._epoch
    if (this.data.qrBusy || !this._current(epoch)) return
    this.setData({ qrBusy: true, qr: '' })
    api.inviteCode(app).then(res => {
      if (!this._current(epoch)) return
      if (this.data.panel !== 'poster') { this.setData({ qrBusy: false }); return }
      const url = api.ok(res) && res.data && typeof res.data.qr === 'string' ? res.data.qr.trim().replace(/^http:/, 'https:') : ''
      this.setData({ qrBusy: false, qr: isTrustedAssetUrl(url) ? url : '' })
    })
  },
  codeError() { this.setData({ qr: '' }) },
  onShareAppMessage() {
    const path = '/pages/index/index'
    // 禁止微信默认截图把邀请名单、收益或个人码带出去。
    const safe = { path, title: '一起探索城瘾', imageUrl: 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/member-1214/r6/3d/gift.png' }
    if (!this._current(this._epoch) || this.data.panel !== 'poster') return safe
    return { ...safe, title: this.data.me + '邀请你加入城瘾', path: path + '?inviter=' + encodeURIComponent(this._owner) }
  },
  async savePoster() {
    const { qr, saving, me } = this.data
    const epoch = this._epoch
    if (saving || !qr || !this._current(epoch)) return
    if (typeof wx.createOffscreenCanvas !== 'function' || !wx.saveImageToPhotosAlbum) { toast('请更新微信后保存海报'); return }
    this.setData({ saving: true })
    const current = () => this._current(epoch) && this.data.panel === 'poster' && !this._hidden && this.data.qr === qr
    try {
      const canvas = wx.createOffscreenCanvas({ type: '2d', width: 700, height: 870 })
      const ctx = canvas.getContext('2d')
      const read = src => new Promise((resolve, reject) => {
        const img = canvas.createImage()
        img.onload = () => resolve(img)
        img.onerror = reject
        // 包内图片按绝对路径直接加载（getImageInfo 回的相对路径画布读不到）；网络图先落成本地路径。
        if (src[0] === '/') img.src = src
        else wx.getImageInfo({ src, fail: reject, success: r => { img.src = r.path } })
      })
      const [code, mark] = await Promise.all([qr, '/images/cy_logo_mark.png'].map(read))
      if (!current()) return
      // 海报导出与页面共用实测主题色。
      const [tile, paper] = await new Promise(resolve => {
        const q = wx.createSelectorQuery()
        q.select('.iv-poster').fields({ computedStyle: ['backgroundColor'] })
        q.select('.iv-paper').fields({ computedStyle: ['backgroundColor', 'color'] })
        q.exec(resolve)
      })
      if (!current()) return
      if (!tile || !tile.backgroundColor || !paper || !paper.backgroundColor || !paper.color) throw new Error('poster colors')
      ctx.fillStyle = tile.backgroundColor; ctx.fillRect(0, 0, 700, 870)
      // 页眉就是邀请卡卡面：标志在左上，芯片从右缘出血，位置同弹层里的 .iv-mini。
      ctx.drawImage(mark, 51, 47, 89, 89)
      ctx.fillStyle = paper.backgroundColor
      ctx.beginPath(); ctx.moveTo(700, 124); ctx.arcTo(617, 124, 617, 205, 17); ctx.arcTo(617, 205, 700, 205, 17); ctx.lineTo(700, 205); ctx.fill()
      ctx.strokeStyle = paper.color; ctx.globalAlpha = .35; ctx.strokeRect(616, 149, 90, 31)
      ctx.globalAlpha = 1; ctx.fillRect(649, 139, 42, 51)
      ctx.globalAlpha = .35; ctx.strokeRect(649, 139, 42, 51); ctx.globalAlpha = 1
      ctx.fillStyle = paper.backgroundColor; ctx.fillRect(0, 330, 700, 540)
      ctx.fillStyle = paper.color; ctx.textAlign = 'center'; ctx.font = 'bold 42px sans-serif'
      ctx.fillText(me + '邀请你加入城瘾', 350, 432, 645)
      ctx.drawImage(code, 177, 476, 346, 346)
      const result = await new Promise((resolve, reject) => wx.canvasToTempFilePath({ canvas, fileType: 'png', success: resolve, fail: reject }))
      // z24: 保存海报=存相册(wx.saveImageToPhotosAlbum,需 scope.writePhotosAlbum),不是分享菜单
      if (current()) wx.saveImageToPhotosAlbum({ filePath: result.tempFilePath, success: () => toast('已保存到相册'), fail: e => {
        const k = classifyAlbumSaveError(e)
        if (k === ALBUM_SAVE.DENIED) modal.show({ title: '需要相册权限', content: '在设置里允许保存到相册后重试。', confirmText: '去设置', cancelText: '取消', success: m => { if (m.confirm) wx.openSetting({}) } })
        else if (k === ALBUM_SAVE.FAILED) toast('保存失败，请重试')
      } })
    } catch (e) { if (current()) toast('海报未生成，请重试') }
    finally { if (this._current(epoch)) this.setData({ saving: false }) }
  }
})
