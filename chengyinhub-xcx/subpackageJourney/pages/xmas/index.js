// 圣诞寻树 · 选一座城(原型 xmasCities)。数据全在分包里(../data/xmas-tree-hunt.js),不发请求。
// 原型这一屏没有开场:进来下一帧卡片就按序号错开 40ms 浮上来。续玩条在城市面板里(原型 .xcity__resume,见 city/index);
// 毛衣翻板在选定路线之后(原型 xmFlipUp,见 city/index)。减少动态效果:卡片直接是终态。
const app = getApp()
const picker = require('./xmas-picker.js')
const { readReducedMotion } = require('../../../utils/motion-preference.js')
const XW = require('../../../utils/xmas-words.js')
const CARDS_KEY = 'cy_xmas_cards_v1'   // 我的圣诞卡(本机,pages/play/utils/xmas-play.js 写):服务端读不到时用它

Page({
  data: {
    statusBarHeight: app.globalData.statusBarHeight,
    navBarHeight: app.globalData.navBarHeight,
    cover: picker.cover,
    credit: picker.credit,
    cities: picker.listedCities(),
    ready: false,
    rm: false,
    coverBad: false,   // 插画没传到 OSS / 加载失败:只剩夜色渐变
    vow: null,         // Lane D:往年圣诞写下的约定 { year, text };明年的今天提醒点进来也落在这一页
  },
  onLoad() {
    if (readReducedMotion()) this.setData({ rm: true, ready: true })
  },
  onReady() {
    // 原型 requestAnimationFrame(() => el.classList.add('in'))
    if (!this.data.ready) setTimeout(() => this.setData({ ready: true }), 16)
  },
  onShow() {
    this._vow()
    this.setData({ cities: picker.listedCities(picker.readCol()).map((c, i) => Object.assign(c, { bad: !!(this.data.cities[i] && this.data.cities[i].bad) })) })
  },
  /** 往年写下的约定:先看本机的圣诞卡,再问服务端(换了手机也在);都没有就不出这一块 */
  _vow() {
    let local = []
    try { const a = wx.getStorageSync(CARDS_KEY); local = Array.isArray(a) ? a.filter((c) => c && c.say).map((c) => ({ date: c.date, notes: [{ title: '', text: c.say }] })) : [] } catch (e) { local = [] }
    const show = (list) => { const v = XW.lastYears(list); if (v || this.data.vow) this.setData({ vow: v || this.data.vow }) }
    show(local)
    if (typeof app.sendRequest !== 'function') return
    app.sendRequest({
      url: '/api/xmas-card/promises', method: 'POST', hideLoading: true, silentError: true, data: {},
      success: (res) => { if (res && res.code == 200 && Array.isArray(res.data)) show(res.data.concat(local)) },
    })
  },
  onCoverError() { this.setData({ coverBad: true }) },
  /** 城市照片加载失败:撤掉坏图,露出毛衣底(原型 .xcs__knit) */
  onCityImgError(e) {
    const i = Number(e.currentTarget.dataset.i)
    if (Number.isInteger(i) && this.data.cities[i]) this.setData({ ['cities[' + i + '].bad']: true })
  },
  openCity(e) {
    const id = e.currentTarget.dataset.id
    if (!id || picker.isHiddenCity(id) || this._navigating) return
    this._navigating = true
    wx.navigateTo({ url: '/subpackageJourney/pages/xmas/city/index?city=' + encodeURIComponent(id), complete: () => { this._navigating = false } })
  },
  onShareAppMessage() {
    return { title: '圣诞寻树 · 在城里走一个狄更斯的圣诞故事', path: '/subpackageJourney/pages/xmas/index', imageUrl: picker.cover }
  },
  goBack() {
    if (getCurrentPages().length > 1) wx.navigateBack()
    else wx.switchTab({ url: '/pages/roam/index' })
  },
})
