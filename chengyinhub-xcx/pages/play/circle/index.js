// 圈层退役兼容壳(2026-08-29 圈层主题并入自由探索,见 migration_20260829_circle_theme_merge_free_explore.sql):
// 站内已无入口,唯一来路是散落在聊天/手机里的旧分享卡片(onShareAppMessage 自传播)。
// 2026-12-31 之后删除本目录并从 app.json 摘除,同 topicadd 壳的排期做法。
const legacy = require('./legacy.js')
const app = getApp()
const circle = require('../utils/circle-theme.js')

Page({
  ...legacy.methods(app, circle),
  onUnload() { this._playDisposed = true },

  data: {
    statusBarHeight: app.globalData.statusBarHeight || 20,
    navBarHeight: app.globalData.navBarHeight || 44,
    loading: true,
    refreshing: false,
    submitting: false,
    // 写回执态,词典见 utils/play-state-contract.js
    receipt: 'ready',
    receiptText: '',
    theme: null,
    combinationText: '',
    offers: [],
    interactions: [],
    card: null,
    noteDrafts: {},
    answerDrafts: {},
    shanghaiDrafts: {},
    readOnly: false,
    readOnlyText: '',
    errorText: '',
    errorKind: 'network',
    errorSub: '',
    errorAction: '重新加载'
  },

  onLoad(options) {
    const topicId = options && options.topicId
    if (!topicId) {
      this.setData({
        loading: false,
        errorText: '探索链接不完整',
        errorKind: 'missing-param',
        errorSub: '',
        errorAction: '返回首页'
      })
      return
    }
    // 圈层已并回自由探索：旧分享链仍进本页。有主题 id 就转统一 play，不再找 circle_theme_code。
    const query = ['topicId=' + topicId]
    const inviteCode = String((options && options.inviteCode) || '').trim()
    if (inviteCode) query.push('inviteCode=' + inviteCode)
    const registrationId = options && options.registrationId
    if (registrationId) query.push('registrationId=' + registrationId)
    wx.redirectTo({ url: '/pages/play/index?' + query.join('&') })
  },

  goBack() {
    const pages = getCurrentPages()
    if (pages.length > 1) wx.navigateBack()
    else wx.reLaunch({ url: '/pages/index/index' })
  },

  onStateAction() {
    if (this.data.errorKind === 'missing-param') {
      this.goBack()
      return
    }
    this.retryLoad()
  },

  retryLoad() {
    if (!this._topicId) {
      this.goBack()
      return
    }
    return this.load()
  },

  setLoadError(response, title, sub) {
    // 有旧卡时刷新失败静默降级:wxml 只在 errorText && !card 渲染,所以这里不再写 stale 文案。
    const stale = !!this.data.card
    const network = response && response.code === 'fail'
    this.setData({
      loading: false,
      refreshing: false,
      errorText: stale ? '' : (network ? '网络没连上' : title),
      errorKind: network ? 'network' : 'data',
      errorSub: stale ? '' : (response && response.msg) || sub,
      errorAction: '重新加载'
    })
  },

  load() {
    if (this._loadPromise) return this._loadPromise
    if (!this.data.card) this.setData({ loading: true, errorText: '' })
    const pending = Promise.resolve(this.loadOnce())
    this._loadPromise = pending
    return pending.then((value) => {
      if (this._loadPromise === pending) this._loadPromise = null
      if (value === false && !this._playDisposed) {
        this.setLoadError({ code: 'fail' }, '探索卡暂时不可用', '请稍后重新加载')
      }
      return value
    }, (error) => {
      if (this._loadPromise === pending) this._loadPromise = null
      throw error
    })
  },

  onShareAppMessage() {
    return {
      title: '一起加入「' + (this.data.theme ? this.data.theme.name : '自由探索') + '」',
      path: '/pages/play/circle/index?topicId=' + this._topicId
        + '&themeCode=' + this._themeCode + '&inviteCode=' + (this.data.card && this.data.card.inviteCode)
    }
  }
})
