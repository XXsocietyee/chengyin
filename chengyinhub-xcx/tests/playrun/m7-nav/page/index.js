'use strict'
// 截图用的壳:真的 play-fly / flow-walk 页面方法 + 真的弹层。这里只补一个「人走到哪」。
const fly = require('../../../../pages/play/utils/play-fly.js').methods(), walk = require('../../../../pages/play/utils/flow-walk.js').methods()
const RF = require('../../../../pages/play/utils/route-fly.js')
Component({
  properties: { page: { type: null, value: null }, lookClass: { type: String, value: '' } },
  data: { mapPopup: { show: false } },
  // 页面方法整份挂上来,这里写了的不盖
  lifetimes: { created() { const page = Object.assign({}, fly, walk); Object.keys(page).forEach((k) => { if (!(k in this)) this[k] = page[k] }) } },
  methods: {
    closeMapPopup() { fly.closeMapPopup.call(this) }, openMapFull() { fly.openMapFull.call(this) },
    openStoryMap() {}, _distText() { return '' }, _flyKind() { return this.data.page.kind },
    begin() {
      const p = this.data.page; this._flyLayout = p.manifest ? RF.layoutFromManifest(p.manifest) : p.coords ? RF.layoutFromCoords(p.coords) : null
      this._flyFlat = p.manifest ? p.img : ''; this.setData(Object.assign({}, p.data, { mapPopup: { show: false } })); if (p.at) this.walkTo(p.at); this.openMapPopup()
    },
    walkTo(q) { this._loc = { latitude: q.lat, longitude: q.lng, accuracy: 10 }; this.data.fmPlayer = q; this._onFlowLocation() },
  },
})
