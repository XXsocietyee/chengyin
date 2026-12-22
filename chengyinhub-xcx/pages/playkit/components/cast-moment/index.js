// cy-cast-moment · 角色时刻(r17-L10 #15,D7=B):正文之外的脚本化消息条 / 留言卡。
// 一个组件,四种外观各一套 class(cm--stardust / paper / survival / cyber,跟 theme-look STYLES)。
// ★ 不仿系统来电:不铺满屏、不用红绿圆钮和电话图标,只是主题里的一张卡,「听」「稍后」两个文字按钮。
Component({
  properties: {
    moment: { type: Object, value: null },
    top: { type: Number, value: 0 },
  },
  observers: {
    moment(m) {
      clearTimeout(this._t);
      if (m && m.show && m.kind === 'msg') this._t = setTimeout(() => this.triggerEvent('close'), 6000);   // 消息条停 6 秒
    },
  },
  detached() { clearTimeout(this._t); },
  methods: {
    onBody() { if (this.data.moment && this.data.moment.kind === 'msg') this.triggerEvent('close'); },
    onClose() { this.triggerEvent('close'); },
    onAnswer() { this.triggerEvent('answer'); },
  },
});
