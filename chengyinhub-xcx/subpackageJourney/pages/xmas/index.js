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
  },
  onLoad() {
    if (readReducedMotion()) this.setData({ rm: true, ready: true })
  },
  onReady() {
    // 原型 requestAnimationFrame(() => el.classList.add('in'))
    if (!this.data.ready) setTimeout(() => this.setData({ ready: true }), 16)
  },
  onShow() {
    const sync = () => this.setData({ cities: picker.listedCities(picker.readCol()).map((c, i) => Object.assign(c, { bad: !!(this.data.cities[i] && this.data.cities[i].bad) })) })
    sync()
    picker.loadRemoteCatalog((changed) => { if (changed) sync() })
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
    // 2026-12-14 业主:只有一条路线的城不进地图,直接打开这条路线的主题页;返回回到这一页
    const url = picker.soloRouteUrl(picker.city(id)) || '/subpackageJourney/pages/xmas/city/index?city=' + encodeURIComponent(id)
    wx.navigateTo({ url, complete: () => { this._navigating = false } })
  },
  onShareAppMessage() {
    return { title: '圣诞寻树 · 在城里走一个狄更斯的圣诞故事', path: '/subpackageJourney/pages/xmas/index', imageUrl: picker.cover }
  },
  // r17-L24 c8 P2-4:内容页,朋友圈单页模式无需登录也能看
  onShareTimeline() {
    return { title: '圣诞寻树 · 在城里走一个狄更斯的圣诞故事', imageUrl: picker.cover }
  },
  goBack() {
    if (getCurrentPages().length > 1) wx.navigateBack()
    else wx.switchTab({ url: '/pages/roam/index' })
  },
})
