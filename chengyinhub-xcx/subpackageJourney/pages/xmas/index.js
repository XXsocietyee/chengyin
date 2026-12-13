// 圣诞寻树 · 选一座城(原型 xmasCities)。数据全在分包里(../data/xmas-tree-hunt.js),不发请求。
// 原型这一屏没有开场:进来下一帧卡片就按序号错开 40ms 浮上来。续玩条在城市面板里(原型 .xcity__resume,见 city/index);
// 毛衣翻板在选定路线之后(原型 xmFlipUp,见 city/index)。减少动态效果:卡片直接是终态。
const app = getApp()
const picker = require('./xmas-picker.js')
const { readReducedMotion } = require('../../../utils/motion-preference.js')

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
    pulse: '',         // 全国的圣诞树(2026-12-13):读不到就不出这一行
  },
  onLoad() {
    if (readReducedMotion()) this.setData({ rm: true, ready: true })
  },
  onReady() {
    // 原型 requestAnimationFrame(() => el.classList.add('in'))
    if (!this.data.ready) setTimeout(() => this.setData({ ready: true }), 16)
  },
  onShow() {
    app.sendRequest({ url: '/api/xmas-card/pulse', method: 'POST', auth: false, hideLoading: true, silentError: true, data: {},
      success: (res) => {
        const d = res && res.code == 200 && res.data, trees = d ? Number(d.trees) || 0 : 0
        if (trees) this.setData({ pulse: '全国已点亮 ' + trees.toLocaleString('en-US') + ' 棵树' + (Number(d.today) ? ' · 今天 ' + Number(d.today).toLocaleString('en-US') + ' 棵' : '') })
      } })
    this.setData({ cities: picker.listedCities(picker.readCol()).map((c, i) => Object.assign(c, { bad: !!(this.data.cities[i] && this.data.cities[i].bad) })) })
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
