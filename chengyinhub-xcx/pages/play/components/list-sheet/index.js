'use strict';
/* list-sheet:游玩页的列表底部卡(proto/sheetsA-r7-1208,原型 stop.js listSheet / cast / cluesList / evidence)。
 * 壳 = proto-sheet(与工具卡、背包同一张卡,按外观换材质);内容 = 原型 .row 列表或一行空态 + 全宽主按钮。
 * 关:先让卡收回控件(out),落定后再发 close,宿主在 close 里卸载。
 *   <list-sheet wx:if="{{x.show}}" show look="{{lookClass}}" kicker="人物表" title="这条线上的人" rows="{{rows}}" empty="…" bind:close="…" />
 *   rows: [{ a: 头像字, t: 名字, d: 一句 }];行里带 photo 时排成三列方格 [{ photo: 图, name: 读屏用 }](原型 evidence 的 .grid) */
const { lookKind, rough, isDice, inkUrl } = require('../../../../components/proto-pop/deckle.js');
const { motionScale } = require('../../../../utils/motion-scale.js');

const OUT_MS = 380;   /* 原型 sheet close:setTimeout(remove, 380) */

Component({
  properties: {
    show: { type: Boolean, value: true },   /* 宿主用 wx:if 挂卸,挂上即开 */
    look: { type: String, value: '' },
    kicker: { type: String, value: '' },
    title: { type: String, value: '' },
    rows: { type: null, value: [] },   /* type:null:页面经 'cast.bill.rows' / 'clueDrawer.rows' 路径写,类数组对象进来时 Array 型会被重置成 [](同 #298 proto-pop acts) */
    empty: { type: String, value: '' },
    ok: { type: String, value: '好的' },
    anchor: { type: String, value: '.fx-story__act, .fx-lhd__more' },   /* 没有按下记录时从右上 ⋯ 长出 */
    maskId: { type: String, value: 'lsMask' },
    reducedMotion: { type: Boolean, value: false },
  },
  data: { _out: false, _kind: 'base', _rough: '', _dice: false, _ink: '', _has: false, _grid: false, _rows: [], _ms: 1 },   /* _has:WXML 里不用 .length(本项目视图层读不到,#148) */
  observers: {
    rows(v) { const a = (Array.isArray(v) ? v : Object.values(v || {})).map((r, _k) => Object.assign({}, r, { _k })); this.setData({ _rows: a, _has: !!a.length, _grid: !!(a[0] && a[0].photo) }); },   // 真机 Q107c:行带位次 _k 作 wx:key(原 wx:key="index" 全是 "")   /* 嵌套数组可能以类数组对象进来:先摊平 */
    look(v) { const k = lookKind(v), dice = isDice(v), seed = k === 'paper' ? this._seed || (this._seed = 1 + Math.floor(Math.random() * 1e6)) : 0; this.setData({ _kind: k, _dice: dice, _rough: seed && !dice ? rough(seed) : '', _ink: seed && dice ? inkUrl(330, 50, seed, v, true) : '' }); },
  },
  lifetimes: { attached() { const m = motionScale(); if (m !== 1) this.setData({ _ms: m }); }, detached() { clearTimeout(this._t); } },
  methods: {
    _leave(detail) {
      if (this.data._out) return;
      if (this.data.reducedMotion) { this.triggerEvent('close', detail || {}); return; }
      this.setData({ _out: true });
      clearTimeout(this._t);
      this._t = setTimeout(() => this.triggerEvent('close', detail || {}), OUT_MS * motionScale());
    },
    onClose(e) { this._leave((e && e.detail) || {}); },
    onOk() { this._leave({ ok: true }); },
  },
});
