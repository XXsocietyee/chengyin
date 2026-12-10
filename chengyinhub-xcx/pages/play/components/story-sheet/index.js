// cy-story-sheet · 剧情「全屏叙事页」外壳(两段式的第二段)
// 第一段是页面里的摘要卡(节点名 + 前 2 行 + 展开),点开后由本组件承接全文。
//
// 转场参照 13_剧情弹窗.mp4 的 Scale+Dim 档(视频里两档对照,取推荐的那档):
//   · 背景页缩到 0.94 并压暗,顶部还留一截圆角露在外面 —— 让人看出前景是「叠」在背景上,
//     不是背景整个消失。背景缩放由页面侧加 class 完成(组件够不到页面根节点),
//     本组件只负责前景面板与压暗层。
//   · 前景面板从下方放大展开,与背景缩放同一条时长/曲线,视觉上是一次连续的推拉。
// ⚠️ 只做外壳:剧情文案与顺序(含防剧透排序)一律由调用方算好传进来,组件不参与排序/裁剪。
const { attach } = require('../../../../utils/i18n.js');
const I18N_NS = require('../../i18n/play.js');
const { resolveMenuChrome } = require('../../../../utils/nav-safe-area.js');
// proto/pop-1208:页面带主题外观时,这张卡用本外观的底部卡材质(原型 popskin.css .sh),从按下的那一行长出来、收回去(spring.js sheetMorph)。
const { lookKind, lookPal, tearUrl } = require('../../../../components/proto-pop/deckle.js');
const { pressOrigin, openCmd, closeCmd } = require('../../../../components/proto-pop/origin.js');
const RADIUS_RPX = { base: 65, stardust: 65, survival: 65, cyber: 42, paper: 0 };   // 画出来的圆角(px×750/390);clip-path 用的布局 px 在模板里按外观给(34 / 22 / 0)
const { motionScale } = require('../../../../utils/motion-scale.js');
const OUT_MS = 380;   // 原型 sheet.close:.out 后 380ms 移除

Component({
  options: { multipleSlots: false },
  properties: {
    show: { type: Boolean, value: false },
    // 节点名/章节名,显示在全文上方
    title: { type: String, value: '' },
    // 小标签(如「我的第 3 步」),可为空
    step: { type: String, value: '' },
    // 剧情配图 hero;为空时不占位,不塞占位图
    cover: { type: String, value: '' },
    // 全文。按 \n 切段落后渲染,组件不改写内容
    text: { type: String, value: '' },
    reduced: { type: Boolean, value: false },
    // 页面 lookClass(主题 look_json → theme-look.js);空 = 没有外观,保持原来的全屏叙事页
    look: { type: String, value: '' },
  },
  // panelTop / closeTop 为 null 时不下发内联 style,由 WXSS 里的兜底值接住(见 index.wxss)
  data: { paras: [], panelTop: null, closeTop: null, on: false, ready: false, dim: false, cmd: '', kind: 'base', pal: 'default', radRpx: 65, tear: '' },
  lifetimes: {
    attached() { this._i18nOff = attach(this, I18N_NS); this._attached = true; this._layout(); if (this.data.show) this._open(); },
    detached() { if (this._i18nOff) this._i18nOff(); this._attached = false; this._seq = (this._seq || 0) + 1; if (this._outT) clearTimeout(this._outT); if (this._tearT) clearTimeout(this._tearT); this._outT = this._tearT = null; },
  },
  observers: {
    show(v) { if (!this._attached) return; if (v) this._open(); else this._close(); },
    look(v) { const k = lookKind(v); this.setData({ kind: k, pal: lookPal(v), radRpx: RADIUS_RPX[k] }); },
    text(v) {
      const raw = String(v == null ? '' : v);
      this.setData({ paras: raw.split('\n').filter((s) => s.trim() !== '') });
    },
  },
  methods: {
    // 面板顶 + 关闭钮顶一次算清,两者用同一套算术,不做任何 DOM 测量。
    //
    // ⚠️ 为什么不用 CSS 的 calc(env(safe-area-inset-top) + var(--cy-space-8)):
    //    实测 env(safe-area-inset-top) 在开发者工具 iPhone12/13 模拟器上解析成 0(而 statusBarHeight 报 47),
    //    面板顶只到 49px,而微信胶囊占 51~83px —— 关闭钮直接扎进胶囊里,纵向压 22px。
    // ⚠️ 为什么不用 createSelectorQuery 去量 .sts__panel 的真实位置再反推:
    //    试过 5 轮(含 .in(this) / nextTick / 隔帧重试),wx:if 刚渲染那一拍 boundingClientRect 一直拿不到,
    //    closeTop 每次都退回兜底值 —— 这条异步测量的路在本环境不可靠,不要再走。
    // 取舍:真机上 env(safe-area-inset-top) 本该等于安全区,这里统一用 statusBarHeight 近似,
    //       面板顶可能比原来低一点点,已确认可接受 —— 换来的是面板顶和关闭钮顶口径统一,不会各算各的。
    _layout() {
      const app = typeof getApp === 'function' ? getApp() : null;
      const g = (app && app.globalData) || {};
      let w = {};
      try { w = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync(); } catch (e) { w = {}; }
      // rpx→px 换算口径与 WXSS 一致(设计稿 750rpx 宽)
      const winW = w.windowWidth || 375;
      const rpx = (v) => (v * winW) / 750;

      let mb = g.menuButtonInfo;
      if (!mb || typeof mb.bottom !== 'number') {
        try { mb = wx.getMenuButtonBoundingClientRect(); } catch (e) { mb = null; }
      }
      const panelTop = resolveMenuChrome(w, mb).sheetTop;
      const closeTop = rpx(24);
      this.setData({ panelTop, closeTop });
    },
    _open() {
      if (this._outT) { clearTimeout(this._outT); this._outT = null; }
      this._seq = (this._seq || 0) + 1;
      const seq = this._seq;
      const kind = lookKind(this.data.look);
      const from = pressOrigin(this);
      this.setData({ on: true, ready: false, dim: false, cmd: '', ms: motionScale(), kind, pal: lookPal(this.data.look), radRpx: RADIUS_RPX[kind] }, () => {
        if (seq !== this._seq || kind === 'base') return;
        this.setData({ ready: true, dim: true, cmd: openCmd(seq, from) });
        if (kind === 'paper') this._tearT = setTimeout(() => { this._tearT = null; this._deckle(seq); }, 80);
      });
    },
    _close() {
      if (!this.data.on || this._outT) return;
      const seq = this._seq;
      if (this.data.kind === 'base' || this.data.reduced) { this.setData({ on: false, ready: false, dim: false, cmd: '' }); return; }
      this.setData({ dim: false, cmd: closeCmd(seq) });   // 卡还画着(ready 不动),遮罩先淡出,卡收回按下的那一行
      this._outT = setTimeout(() => { this._outT = null; if (seq === this._seq && !this.data.show) this.setData({ on: false, ready: false, cmd: '' }); }, OUT_MS * (this.data.ms || 1));
    },
    // 纸本:按卡的实际尺寸画一道毛边(量不到就保持直边纸)
    _deckle(seq) {
      const seed = this._seed || (this._seed = 1 + Math.floor(Math.random() * 1e9));
      this.createSelectorQuery().select('.sts__panel').boundingClientRect((r) => {
        if (seq !== this._seq || !r || !r.width) return;
        this.setData({ tear: tearUrl(r.width, r.height, seed) });
      }).exec();
    },
    onClose() { this.triggerEvent('close'); },
    // 面板本身吞掉点击,避免点正文时被压暗层的关闭接住
    noop() {},
  },
});
