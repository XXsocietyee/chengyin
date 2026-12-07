// 圣诞寻树 · 选一座城(原型 xmasCities)。数据全在分包里(../data/xmas-tree-hunt.js),不发请求。
// 顶上一条「继续」:玩家页记下的上一局(pages/play/utils/xmas-play.js),点了回到那一局,故事流自己续到上次读到的地方(story-resume)。
const app = getApp()
const picker = require('./xmas-picker.js')

Page({
  data: {
    statusBarHeight: app.globalData.statusBarHeight,
    navBarHeight: app.globalData.navBarHeight,
    cover: picker.cover,
    credit: picker.credit,
    cities: picker.cityCards(),
    resume: null,
    cards: 0,
    coverBad: false,   // 插画没传到 OSS / 加载失败:落回毛衣底 + 书名
  },
  onShow() {
    this.setData({ resume: picker.readResume(), cards: picker.cardCount() })
  },
  onCoverError() { this.setData({ coverBad: true }) },
  /** 城市封面加载失败:撤掉坏图,露出毛衣底(城名本来就压在下沿深色渐变上) */
  onCityImgError(e) {
    const i = Number(e.currentTarget.dataset.i)
    if (Number.isInteger(i) && this.data.cities[i]) this.setData({ ['cities[' + i + '].bad']: true })
  },
  openCity(e) {
    const id = e.currentTarget.dataset.id
    if (!id || this._navigating) return
    this._navigating = true
    wx.navigateTo({ url: '/subpackageJourney/pages/xmas/city/index?city=' + encodeURIComponent(id), complete: () => { this._navigating = false } })
  },
  continueRun() {
    const r = this.data.resume
    if (!r || this._navigating) return
    this._navigating = true
    const url = r.regId
      ? '/pages/play/index?topicId=' + r.topicId + '&registrationId=' + r.regId + '&entry=ticket'
      : '/pages/topic/index/index?id=' + r.topicId
    wx.navigateTo({ url, complete: () => { this._navigating = false } })
  },
  onShareAppMessage() {
    return { title: '圣诞寻树 · 在城里走一个狄更斯的圣诞故事', path: '/subpackageJourney/pages/xmas/index', imageUrl: picker.cover }
  },
  goBack() {
    if (getCurrentPages().length > 1) wx.navigateBack()
    else wx.switchTab({ url: '/pages/roam/index' })
  },
})
