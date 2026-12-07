// 圣诞寻树 · 选一座城(原型 xmasCities)。数据全在分包里(../data/xmas-tree-hunt.js),不发请求。
// 原型这一屏没有「继续」:续玩条在城市面板里(原型 .xcity__resume,见 city/index)。
// 进场:先把毛衣从下往上织完(原型 xmKnitAnim,画布逐行,不新增关键帧),面板从底边翻起再翻走,
// 然后卡片按序号错开 40ms 浮上来。减少动态效果:不织、不翻,城市列表直接是终态。雪画在字下面那张画布上。
const app = getApp()
const picker = require('./xmas-picker.js')
const knit = require('./knit-anim.js')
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
    knit: false,
    knitIn: false,
    knitOn: false,
    knitGo: false,
    knitOut: false,
    coverBad: false,   // 插画没传到 OSS / 加载失败:只剩夜色渐变
  },
  onLoad() {
    const rm = readReducedMotion()
    // 终态 = 城市列表已经在。减少动态效果不播开场毛衣。
    if (rm) this.setData({ rm: true, ready: true, knit: false })
    else this.setData({ knit: true })
  },
  onReady() {
    if (this.data.rm || !this.data.knit) return
    setTimeout(() => { if (!this._knitOff) this.setData({ knitIn: true }) }, 16)
    this._knitBegin(0)
    // 面板 1.1s 翻平后出字,按钮再晚 0.4s;停 2.6s 自己翻走(原型 xmFlipUp)。针脚还在往上织。
    this._knitTitleT = setTimeout(() => {
      if (this._knitOff || this._knitLeft) return
      this.setData({ knitOn: true })
      this._knitGoT = setTimeout(() => { if (!this._knitLeft && !this._knitOff) this.setData({ knitGo: true }) }, 400)
      this._knitLeaveT = setTimeout(() => this.leaveKnit(), 2600)
    }, 1100)
  },
  onUnload() {
    this._knitOff = true
    clearTimeout(this._knitTitleT)
    clearTimeout(this._knitGoT)
    clearTimeout(this._knitLeaveT)
    const node = this._knitNode
    if (node && this._knitRaf && node.cancelAnimationFrame) node.cancelAnimationFrame(this._knitRaf)
  },
  onShow() {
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
    if (!id || this.data.knit || picker.isHiddenCity(id) || this._navigating) return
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
  hold() {},
  /** 画布没出来就直接给城市列表,不把人留在空屏上 */
  _knitBegin(tryN) {
    wx.createSelectorQuery().in(this).select('#xkKnit').fields({ node: true, size: true }).exec((res) => {
      const node = res && res[0] && res[0].node
      const w = res && res[0] && res[0].width
      const h = res && res[0] && res[0].height
      if (!node || !w || !h) {
        if (!tryN && !this._knitOff) setTimeout(() => this._knitBegin(1), 50)
        else this.setData({ knit: false, ready: true })
        return
      }
      let dpr = 1
      try { dpr = Math.min(2, (wx.getWindowInfo() || {}).pixelRatio || 1) } catch (e) { dpr = 1 }
      node.width = w * dpr
      node.height = h * dpr
      this._knitNode = node
      const ctx = node.getContext('2d')
      ctx.scale(dpr, dpr)
      const model = knit.create(w, h, 'start')
      const loop = (now) => {
        if (this._knitOff) return
        knit.paint(ctx, model, now || Date.now(), false)
        this._knitRaf = node.requestAnimationFrame(loop)
      }
      this._knitRaf = node.requestAnimationFrame(loop)
    })
  },
  /** 翻走毛衣,城市卡片再浮上来。点画面或「继续」都能提前走。 */
  leaveKnit() {
    if (this._knitLeft || !this.data.knit) return
    this._knitLeft = true
    clearTimeout(this._knitTitleT)
    clearTimeout(this._knitGoT)
    clearTimeout(this._knitLeaveT)
    this.setData({ knitOut: true })
    setTimeout(() => {
      this._knitOff = true
      this.setData({ knit: false, ready: true })
    }, 520)
  },
})
