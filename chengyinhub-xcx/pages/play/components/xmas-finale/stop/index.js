// 圣诞寻树 · 故事流站卡(原型 xmasgame.js nextCard → .nx.xnx)。数据由 pages/play/utils/xmas-play.js stopCard() 从节点字段拼好,
// 这里只画;点卡片本身 = 外层 openKitStart(原型 openStop),「看大图」用 previewImage,「怎么走」用 openLocation(原型 openInMaps)。
Component({
  properties: { stop: { type: Object, value: null } },
  data: { bad: false },
  methods: {
    onImgError() { this.setData({ bad: true }) },
    zoom() { const s = this.data.stop; if (s && s.pic) wx.previewImage({ current: s.pic, urls: [s.pic] }) },
    route() {
      const s = this.data.stop
      if (!s || !s.lat || !s.lng) return
      wx.openLocation({ latitude: s.lat, longitude: s.lng, name: s.name, address: s.addr || '', scale: 17, fail() {} })
    },
  },
})
