'use strict';
/* list-sheet:游玩页的列表底部卡(proto/sheetsA-r7-1208,原型 stop.js listSheet / cast / cluesList / evidence)。
 * 壳 = proto-sheet(与工具卡、背包同一张卡,按外观换材质);内容 = 原型 .row 列表或一行空态 + 全宽主按钮。
 * 关:先让卡收回控件(out),落定后再发 close,宿主在 close 里卸载。
 *   <list-sheet wx:if="{{x.show}}" show look="{{lookClass}}" kicker="人物表" title="这条线上的人" rows="{{rows}}" empty="…" bind:close="…" />
 *   rows: [{ a: 头像字, t: 名字, d: 一句, r: 行尾 }] */
const { lookKind, rough } = require('../../../../components/proto-pop/deckle.js');
const { haptic } = require('../../../../utils/motion.js');

const OUT_MS = 380;   /* 原型 sheet close:setTimeout(remove, 380) */

Component({
  properties: {
    show: { type: Boolean, value: false },
    look: { type: String, value: '' },
    kicker: { type: String, value: '' },
    title: { type: String, value: '' },
    rows: { type: Array, value: [] },
    empty: { type: String, value: '' },
    ok: { type: String, value: '好的' },
    alt: { type: String, value: '' },
    anchor: { type: String, value: '' },
    maskId: { type: String, value: 'lsMask' },
    reducedMotion: { type: Boolean, value: false },
  },
  data: { _out: false, _kind: 'base', _rough: '' },
  observers: {
    look(v) { const k = lookKind(v); this.setData({ _kind: k, _rough: k === 'paper' ? rough(this._seed || (this._seed = 1 + Math.floor(Math.random() * 1e6))) : '' }); },
    show(v) { if (v && this.data._out) { clearTimeout(this._t); this.setData({ _out: false }); } },
  },
  lifetimes: { detached() { clearTimeout(this._t); } },
  methods: {
    _leave(detail) {
      if (this.data._out) return;
      if (this.data.reducedMotion) { this.triggerEvent('close', detail || {}); return; }
      this.setData({ _out: true });
      clearTimeout(this._t);
      this._t = setTimeout(() => this.triggerEvent('close', detail || {}), OUT_MS);
    },
    onClose(e) { this._leave((e && e.detail) || {}); },
    onOk() { haptic({ type: 'light', reducedMotion: this.data.reducedMotion }); this._leave({ ok: true }); },
    onAlt() { haptic({ type: 'light', reducedMotion: this.data.reducedMotion }); this._leave({ alt: true }); },
  },
});
