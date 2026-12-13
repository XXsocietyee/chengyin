// 圣诞寻树 · 故事流站卡(原型 xmasgame.js nextCard → .nx.xnx)。数据由 pages/play/utils/xmas-play.js stopCard() 从节点字段拼好,
// 这里只画;点卡片本身 = 外层 openKitStart(原型 openStop),「看大图」用 previewImage,「怎么走」用 openLocation(原型 openInMaps)。
Component({
  properties: { stop: { type: Object, value: null } },
  data: { bad: false, rm: false, knitOn: false, badgeShow: false, badgeOn: false, lineOn: false },
  observers: {
    /** 拍完一站(done 在眼前由 false 变 true):顶上弹徽章条 2.6s + 震一下(原型 xmBadgeShow)。进页时已经走完的不弹。 */
    'stop.done': function (done) {
      const was = this._wasDone
      this._wasDone = !!done
      const s = this.data.stop
      if (was !== false || !done || !s || this._dead) return
      if (s.line) setTimeout(() => { if (!this._dead) this.setData({ lineOn: true }) }, s.badge ? 3200 : 600)   // 业主 12-14:树下留一句弹窗,徽章条收走后弹一次
      if (!s.badge) return
      require('../../../../../utils/motion.js').haptic({ type: 'medium', reducedMotion: this.data.rm })
      this.setData({ badgeShow: true, badgeOn: this.data.rm })
      if (!this.data.rm) setTimeout(() => { if (!this._dead) this.setData({ badgeOn: true }) }, 16)
      setTimeout(() => {
        if (this._dead) return
        this.setData({ badgeOn: false })
        setTimeout(() => { if (!this._dead) this.setData({ badgeShow: false }) }, this.data.rm ? 0 : 400)
      }, 2600)
    },
  },
  lifetimes: {
    attached() {
      let rm = false
      try { rm = !!require('../../../../../utils/motion-preference.js').readReducedMotion() } catch (e) { rm = false }
      if (rm) this.setData({ rm: true, knitOn: true })
    },
    detached() { this._dead = true },
  },
  methods: {
    lineOff() { this.setData({ lineOn: false }) },
    onImgError() {
      if (this.data.rm) { this.setData({ bad: true, knitOn: true }); return }
      this.setData({ bad: true, knitOn: false })
      setTimeout(() => { if (!this._dead) this.setData({ knitOn: true }) }, 30)
    },
    zoom() { const s = this.data.stop; if (s && s.pic) wx.previewImage({ current: s.pic, urls: [s.pic] }) },
    route() {
      const s = this.data.stop
      if (!s || !s.lat || !s.lng) return
      wx.openLocation({ latitude: s.lat, longitude: s.lng, name: s.name, address: s.addr || '', scale: 17, fail() {} })
    },
  },
})
