// cy-walk-mode · 边走边听(xfer-20261207 FLOW,原型 web/src/world/walk.js openWalk)
// 一屏安静的陪走:章节牌、本章真实进度、下一站名字与步行分钟、指向下一站的箭头;到了就亮「开始这一站」。
// 读数全由页面算好(pages/play/utils/flow-walk.js walkView),本组件只画、只发事件:
//   close(看全文)/ nav(导航,交给微信地图)/ start(回到故事流里这一站的卡)/ voice(整章旁白开关,作者配了才出)。
// 业主规则:没有提示音;到站的提醒是页面那边的轻震。减少动态效果:不淡入、箭头不过渡。
Component({
  properties: {
    view: { type: Object, value: null },
    out: { type: Boolean, value: false },
    voice: { type: Boolean, value: false },
    voiceOn: { type: Boolean, value: false },
    top: { type: Number, value: 0 },
    reducedMotion: { type: Boolean, value: false },
  },
  data: { entered: false, up: false },
  observers: {
    /* 到站卡(或「这一章走完了」卡)刚挂上:先停在屏下,30ms 后加 is-up 升起(原型 walkArr .6s) */
    'view.next.arrived, view.next'(arrived, next) {
      const card = !next || !!arrived;
      if (card === this._card) return;
      this._card = card;
      clearTimeout(this._u);
      if (!card) { if (this.data.up) this.setData({ up: false }); return; }
      if (this.data.reducedMotion) { this.setData({ up: true }); return; }
      this.setData({ up: false });
      this._u = setTimeout(() => this.setData({ up: true }), 30);
    },
  },
  lifetimes: {
    attached() {
      const v = this.data.view;
      if (v && (!v.next || v.next.arrived)) { this._card = true; this.setData({ up: true }); }   // 一打开就已到站:卡和整屏一起淡入,不再单独升
      if (this.data.reducedMotion) { this.setData({ entered: true }); return; }
      this._t = setTimeout(() => this.setData({ entered: true }), 30);
    },
    detached() { clearTimeout(this._t); clearTimeout(this._u); },
  },
  methods: {
    onClose() { this.triggerEvent('close'); },
    onNav() { this.triggerEvent('nav'); },
    onStart() { this.triggerEvent('start'); },
    onVoice() { this.triggerEvent('voice'); },
    noop() {},
  },
});
