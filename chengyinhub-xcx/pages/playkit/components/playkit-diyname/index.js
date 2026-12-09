// cy-playkit-diyname · DIY 作品命名(Figma v5.1,node 47:270)
//
// 输入值不由组件自己持有:name 是要提交进服务端的业务数据,所有权留在页面,
// 组件只负责把 input / 备选点选往上抛。否则弹窗一关值就没了,重开还得再打一遍。
const reducedMotionBehavior = require('../../../../behaviors/reduced-motion.js');
const motion = require('../../../../utils/motion.js');
// 2026-08-27 触感:只落在「提交」这一下;输入与点备选是过程,不给手感。
// 2026-12-08 原型 KIT.diyname:服务端存下名字(named)那一下再给一次成功触感,750ms 后收成「作品命名 · 名字」一条(原型 gk-won)。
const WON_MS = 750;
const { lookClassOfHost } = require('../../utils/gk-look-host.js');
const { toList } = require('../../utils/kit-list.js');
/** 玩家页根上的 lookClass(look--stardust … look-palette--blue)→ gk-look--* gk-pal--*(gk-looks.wxss 认;与 cy-play-stage 同口径)。
 *  这一屏不套台面,卡面的外观类由自己挂;只读 look_json 生成的类名,不认主题 id。 */
function gkLookClass(lookClass) {
  const s = ' ' + String(lookClass || '') + ' ';
  const look = /\slook--([a-z]+)\s/.exec(s);
  if (!look) return '';
  const pal = /\slook-palette--([a-z]+)\s/.exec(s);
  return 'gk-look--' + look[1] + ' gk-pal--' + (pal ? pal[1] : 'default');
}
Component({
  behaviors: [reducedMotionBehavior],
  options: { multipleSlots: true },
  properties: {
    inline: { type: Boolean, value: false }, // 故事流内嵌:不出半屏,原位渲染
    named:       { type: Boolean, value: false },   // 服务端已存下名字:按钮是「继续」,点了收起
    show:        { type: Boolean, value: false },
    eyebrow:     { type: String,  value: '你的作品' },
    title:       { type: String,  value: '' },
    photoUrl:    { type: String,  value: '' },
    // 只有空格不算起了名(原型 input.value.trim()):hasName 给按钮用
    value:       { type: String,  value: '', observer(v) { this.setData({ hasName: !!String(v || '').trim() }); } },
    // 备选可能以 {0:…} 进来:条数算好,WXML 不读 .length
    suggestions: { type: Array,   value: [], observer(v) { this.setData({ sugCount: toList(v).length }); } },
    maxLength:   { type: Number,  value: 16 },
    ctaLabel:    { type: String,  value: '提交作品' },
    submitting:  { type: Boolean, value: false },
  },
  data: { won: false, gkLook: '', hasName: false, sugCount: 0 },
  observers: {
    // 打开时再认一次外观:attached 那一拍玩家页的 lookClass 可能还没写进来(没认出就挂 dn--nolook,落成页面金色强调色)
    show: function (show) { if (show) this._syncLook(); },
    'named, show': function (named, show) {
      if (this._wonT) { clearTimeout(this._wonT); this._wonT = null; }
      const was = this._named;
      this._named = !!named;
      if (!named || !show) { if (this.data.won) this.setData({ won: false }); return; }
      // 重进看到已起过名的:直接是收起的样子,不震
      if (was !== false) { if (!this.data.won) this.setData({ won: true }); return; }
      motion.haptic({ reducedMotion: this.data.reducedMotion, type: 'medium' });
      this._wonT = setTimeout(() => { this._wonT = null; if (this.data.named) this.setData({ won: true }); }, WON_MS);
    },
  },
  lifetimes: {
    attached() { this._syncLook(); },
    detached() { if (this._wonT) { clearTimeout(this._wonT); this._wonT = null; } },
  },
  methods: {
    _syncLook() {
      const gkLook = gkLookClass(lookClassOfHost(this));
      if (gkLook !== this.data.gkLook) this.setData({ gkLook });
    },
    onInput(e) {
      this.triggerEvent('namechange', { value: e.detail.value });
    },
    onPickSuggestion(e) {
      if (this.data.named) return;
      const name = e.currentTarget.dataset.name;
      if (!name) return;
      this.triggerEvent('namechange', { value: name });
    },
    onSubmit() {
      if (this.data.named) { this.triggerEvent('close'); return; }
      const name = String(this.data.value || '').trim();
      if (this.data.submitting || !name) return;
      // 提交命名 = 这一轮创作定稿。输入与点选备选都不震(那是过程,不是结果)
      motion.haptic({ reducedMotion: this.data.reducedMotion });
      this.triggerEvent('submit', { value: name });
    },
    onClose() { this.triggerEvent('close'); },
    /* 有草稿时 cy-sheet 只发 requestclose,由页面决定"保存/放弃" —— 组件不替它拿主意 */
    onRequestClose(e) { this.triggerEvent('requestclose', e.detail); },
  },
});
