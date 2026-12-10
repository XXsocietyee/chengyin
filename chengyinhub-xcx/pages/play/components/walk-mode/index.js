// cy-walk-mode · 边走边听(xfer-20261207 FLOW,原型 web/src/world/walk.js openWalk)
// 一屏安静的陪走:章节牌、本章真实进度、下一站名字与步行分钟、指向下一站的箭头;到了就亮「开始这一站」。
// 读数全由页面算好(pages/play/utils/flow-walk.js walkView),本组件只画、只发事件:
//   close(看全文)/ nav(导航,交给微信地图)/ start(回到故事流里这一站的卡)/ voice(整章旁白开关,作者配了才出)。
// 业主规则:没有提示音;到站的提醒是页面那边的轻震。减少动态效果:不淡入、箭头不过渡。
const { attach } = require('../../../../utils/i18n.js')
const I18N_NS = require('../../i18n/play.js')
Component({
  properties: {
    view: { type: Object, value: null },
    out: { type: Boolean, value: false },
    voice: { type: Boolean, value: false },
    voiceOn: { type: Boolean, value: false },
    top: { type: Number, value: 0 },
    reducedMotion: { type: Boolean, value: false },
  },
  data: { entered: false },
  lifetimes: {
    attached() {
      this._i18nOff = attach(this, I18N_NS)
      if (this.data.reducedMotion) { this.setData({ entered: true }); return; }
      this._t = setTimeout(() => this.setData({ entered: true }), 30);
    },
    detached() { if (this._i18nOff) this._i18nOff(); clearTimeout(this._t); },
  },
  methods: {
    onClose() { this.triggerEvent('close'); },
    onNav() { this.triggerEvent('nav'); },
    onStart() { this.triggerEvent('start'); },
    onVoice() { this.triggerEvent('voice'); },
    noop() {},
  },
});
