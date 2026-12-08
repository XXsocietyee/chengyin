'use strict';
/* proto-pop/sheet:游玩页底部卡(xfer-20261207 POP 车道,原型 stop.js sheet() + spring.js sheetMorph + popskin.css .sh 材质)。
 * 卡从按下的控件里长出来(clip-path 弹簧),内容从模糊里清出来;关时收回控件。抓手 / 头部往下拖可关(原型 sheet 覆写的拖拽)。
 * 内容走插槽。show 置真打开;out 置真先跑收回(宿主随后卸载);点遮罩 / ✕ / 拖拽关发 close。
 *   <proto-sheet show="{{x}}" out="{{xOut}}" look="{{lookClass}}" kicker="游玩工具" title="{{topicName}}" reduced-motion="{{reducedMotion}}" bind:close="…">…</proto-sheet> */
const reducedMotionBehavior = require('../../../behaviors/reduced-motion.js');
const { haptic } = require('../../../utils/motion.js');
const { tearUrl, lookKind, lookPal } = require('../deckle.js');
const { pressOrigin, openCmd, closeCmd, queryOwner } = require('../origin.js');
const pressOriginBehavior = require('../press.js');

/* 圆角两套:data-rad 给 clip-path,单位是布局 px(与 getBoundingClientRect 一致)。
 * 画出来的 --sh-rad 是 rpx(px×750/390):星尘 / 末世 34→65,城市 22→42,纸本 0(平的毛边纸)。 */
const RADIUS = { base: 34, stardust: 34, survival: 34, cyber: 22, paper: 0 };
const RADIUS_RPX = { base: 65, stardust: 65, survival: 65, cyber: 42, paper: 0 };


Component({
  behaviors: [reducedMotionBehavior, pressOriginBehavior],
  options: { multipleSlots: false },
  properties: {
    show: { type: Boolean, value: false },
    out: { type: Boolean, value: false },
    look: { type: String, value: '' },
    title: { type: String, value: '' },
    anchor: { type: String, value: '' },   /* 没有按下记录时的起点:宿主页里的选择器(如右上角 ⋯) */
    kicker: { type: String, value: '' },
    head: { type: Boolean, value: true },   /* 背包自带「背包 + 关闭」,只要抓手和材质 */
    topGap: { type: Number, value: 0 },     /* 顶栏让位,px;0 用样式里的默认最大高度 */
    maskId: { type: String, value: 'tshMask' },
    neutral: { type: Boolean, value: false },   /* 原型 sheet(…, {cls:'neutral'}):导航这类不随外观换材质的卡(深灰底),卡里的按钮 / 关闭钮仍是本外观的 */
    light: { type: Boolean, value: false },     /* 原型 .sh.neutral.light:浅色底图时卡也是浅的 */
    switching: { type: Boolean, value: false }, /* 业主规则:带页签 / 步骤的弹层是悬浮卡,离两侧和底 24rpx */
  },
  data: { _on: false, _ready: false, _cmd: '', _fit: 0, _kind: 'base', _pal: 'default', _rad: 34, _radRpx: 65, _tear: '' },
  observers: {
    'show, out': function (show, out) {
      if (!this._attached) return;   /* 首次挂载由 attached 接手:还没进节点树时量不到起点 */
      if (show && !out) this._open();
      else if (show && out) this._close();
      else { this._opened = false; this.setData({ _on: false, _cmd: '' }); }
    },
    'look, neutral': function (v, neutral) { const k = lookKind(v); const m = neutral ? 'base' : k; this.setData({ _kind: k, _pal: lookPal(v), _rad: RADIUS[m], _radRpx: RADIUS_RPX[m] }); },
  },
  lifetimes: {
    attached() { this._attached = true; if (this.data.show && !this.data.out) this._open(); },
    detached() { this._attached = false; this._seq = (this._seq || 0) + 1; if (this._fitT) clearTimeout(this._fitT); this._fitT = null; },
  },
  methods: {
    noop() {},
    _open() {
      if (this._opened) return;
      this._opened = true;
      this._seq = (this._seq || 0) + 1;
      const seq = this._seq;
      const kind = lookKind(this.data.look);
      const mat = this.data.neutral ? 'base' : kind;   /* 中性卡不是毛边纸,圆角用基础的 34 */
      this.setData({ _kind: kind, _pal: lookPal(this.data.look), _rad: RADIUS[mat], _radRpx: RADIUS_RPX[mat], _on: false, _ready: false, _cmd: '' }, () => {
        this._origin((from) => {
          if (seq !== this._seq) return;
          this.setData({ _on: true, _ready: true, _cmd: openCmd(seq, from) });
          if (mat === 'paper') this._deckle(seq);
        });
      });
    },
    _close() {
      if (!this._opened) return;
      this._opened = false;
      this.setData({ _on: false, _cmd: closeCmd(this._seq) });
    },
    _origin(cb) {
      const pressed = pressOrigin(this);
      if (pressed) { cb(pressed); return; }
      const owner = queryOwner(this);
      if (!this.data.anchor || !owner) { cb(null); return; }
      owner.createSelectorQuery().selectAll(this.data.anchor).boundingClientRect((list) => {
        const r = (list || []).find((x) => x && x.width > 0 && x.height > 0);
        cb(r ? { left: r.left, top: r.top, width: r.width, height: r.height } : null);
      }).exec();
    },
    _deckle(seq) {
      const seed = this._seed || (this._seed = 1 + Math.floor(Math.random() * 1e9));
      this.createSelectorQuery().select('.sh').boundingClientRect((r) => {
        if (seq !== this._seq || !r || !r.width) return;
        this.setData({ _tear: tearUrl(r.width, r.height, seed) });
      }).exec();
    },
    /* 卡里的内容马上要换(页签 / 步骤 / 详情):换内容的 setData 之前调。视图层(morph.wxs sheetFit)记下当前高度,
     * 内容一换就从旧高度滑到新高度(原型 games.css .bag2.morph:.55s cubic-bezier(.45,0,.2,1),不回弹);只写 transform / clip-path。 */
    contentWillChange() {
      if (!this._opened || !this.data._on) return false;
      this.setData({ _fit: this.data._fit + 1 });
      if (this.data._tear) {   /* 纸本:高度变了,毛边按新尺寸重画 */
        const seq = this._seq;
        if (this._fitT) clearTimeout(this._fitT);
        this._fitT = setTimeout(() => { this._fitT = null; if (seq === this._seq) this._deckle(seq); }, this.data.reducedMotion ? 60 : 640);
      }
      return true;
    },
    /* 只认点在遮罩本身(原型 e.target === w),卡面上的点按不关 */
    onMask(e) { if (e && e.target && e.target.id !== this.data.maskId) return; this.triggerEvent('close', {}); },
    /* cy-back-guard:安卓物理返回 / iOS 侧滑 = 关这一层(与点 ✕ 同一条路) */
    onBack() { this.triggerEvent('close', { back: true }); },
    onX() { haptic({ type: 'light', reducedMotion: this.data.reducedMotion }); this.triggerEvent('close', {}); },
    /* morph.wxs 拖拽关闭回调 */
    onDragClose() { this.triggerEvent('close', { drag: true }); },
  },
});
