'use strict';
/* 底部卡,用法见 docs/delivery/dice-run/proto-pop.md */
const reducedMotionBehavior = require('../../../behaviors/reduced-motion.js');
const { motionScale } = require('../../../utils/motion-scale.js');
const { tearUrl, sheetUrl, isDice, lookKind, lookPal } = require('../deckle.js');
const { hostPage, pressOrigin, openCmd, closeCmd, queryOwner, pressOriginBehavior } = require('../origin.js');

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
    neutral: { type: Boolean, value: false },   /* 原型 .sh.neutral:中性卡(导航) */
    light: { type: Boolean, value: false },     /* 浅底图用浅卡 */
    switching: { type: Boolean, value: false }, /* 带切换的弹层:离边 24rpx */
  },
  data: { _on: false, _ready: false, _ms: 1, _cmd: '', _fit: 0, _kind: 'base', _pal: 'default', _rad: 34, _radRpx: 65, _tear: '', _dice: false, _paper: '' },
  observers: {
    'show, out': function (show, out) {
      if (!this._attached) return;   /* 首次挂载由 attached 接手:还没进节点树时量不到起点 */
      if (show && !out) this._open();
      else if (show && out) this._close();
      else { this._opened = false; this.setData({ _on: false, _cmd: '' }); }
    },
    'look, neutral': function (v, neutral) { const k = lookKind(v); const m = neutral ? 'base' : k; this.setData({ _dice: isDice(v), _kind: k, _pal: lookPal(v), _rad: RADIUS[m], _radRpx: RADIUS_RPX[m] }); },
  },
  lifetimes: {
    attached() { this._attached = true; if (this.data.show && !this.data.out) this._open(); },
    detached() { this._attached = false; this._seq = (this._seq || 0) + 1; if (this._fitT) clearTimeout(this._fitT); this._fitT = null; },
  },
  methods: {
    noop() {},
    bagTick(e) {
      if (!this._q || !this._opened) return;
      const key = e.target?.dataset?.tick;
      if (key && key === e.currentTarget.dataset.tick) this._q?.mark(key, e.detail?.propertyName || '', e.timeStamp);
      if (e.at) this._q?.mark('shm-in', '', e.at);
    },
    _open() {
      if (this._opened) return;
      this._opened = true;
      this._seq = (this._seq || 0) + 1;
      const seq = this._seq;
      const kind = lookKind(this.data.look);
      const mat = this.data.neutral ? 'base' : kind;
      const q = this._q = mat === 'survival' && this.data.maskId === 'bagMask' ? hostPage(this)?._qBag : null;
      this.setData({ _lab: q ? 'q' + q.n : '', _kind: kind, _pal: lookPal(this.data.look), _rad: RADIUS[mat], _radRpx: RADIUS_RPX[mat], _ms: motionScale(), _on: false, _ready: false, _cmd: '' }, () => {
        this._origin((from) => {
          if (seq !== this._seq) return;
          const cmd = openCmd(seq, from);
          if (q) q.mark('ready', from && isDice(this.data.look) ? 'flat' : 'open');
          this.setData({ _on: true, _ready: true, _cmd: from && mat === kind && isDice(this.data.look) ? cmd.replace('open', 'flat') : cmd });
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
        cb((list || []).find((x) => x && x.width > 0 && x.height > 0) || null);
      }).exec();
    },
    _deckle(seq) {
      const seed = this._seed || (this._seed = 1 + Math.floor(Math.random() * 1e9));
      this.createSelectorQuery().select('.sh').boundingClientRect((r) => {
        if (seq !== this._seq || !r || !r.width) return;
        if (isDice(this.data.look)) this.setData({ _paper: sheetUrl(r.width, r.height, seed, this.data.look) });
        else this.setData({ _tear: tearUrl(r.width, r.height, seed) });
      }).exec();
    },
    /* 换内容的 setData 之前调:morph.wxs sheetFit 记下当前高度,内容一换卡高滑过去 */
    contentWillChange() {
      if (!this._opened || !this.data._on) return false;
      this.setData({ _fit: this.data._fit + 1 });
      if (this.data._tear || this.data._paper) {
        const seq = this._seq;
        if (this._fitT) clearTimeout(this._fitT);
        this._fitT = setTimeout(() => { this._fitT = null; if (seq === this._seq) this._deckle(seq); }, this.data.reducedMotion ? 60 : 640);
      }
      return true;
    },
    /* 只认点在遮罩本身(原型 e.target === w),卡面上的点按不关 */
    onMask(e) { if (e && e.target && e.target.id !== this.data.maskId) return; this.triggerEvent('close', {}); },
    onBack() { this.triggerEvent('close', { back: true }); },
    onX() { this.triggerEvent('close', {}); },
    /* morph.wxs 拖拽关闭回调 */
    onDragClose() { this.triggerEvent('close', { drag: true }); },
  },
});
