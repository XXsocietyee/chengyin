'use strict';
/* tools-sheet:游玩页「游玩工具」底部卡(xfer-20261207 POP 车道,原型 stop.js openTools + sheet() + spring.js sheetMorph)。
 * 替换原来右上角的「更多」角菜单:卡从按下的 ⋯ 按钮里长出来(clip-path 弹簧),内容从模糊里清出来;
 * 关时收回按钮。抓手 / 头部往下拖可关(原型 sheet 覆写的拖拽)。
 * 行本身仍由页面插进来(<slot/>,行内容与守卫一字不改),样式见同目录 rows.wxss(页面 index.wxss 一行 @import)。
 *
 *   <tools-sheet class="tsh-host" show="{{sessionToolsOpen}}" out="{{toolsOut}}" look="{{lookClass}}" title="{{topicName}}"
 *                reduced-motion="{{reducedMotion}}" bind:close="toggleSessionTools"> …行… </tools-sheet> */
const reducedMotionBehavior = require('../../../../behaviors/reduced-motion.js');
const { haptic } = require('../../../../utils/motion.js');
const { tearUrl, lookKind } = require('../../../../components/proto-pop/deckle.js');
const { pressOrigin, openCmd, closeCmd } = require('../../../../components/proto-pop/origin.js');

/* 原型每种外观底部卡的圆角(px):星尘 / 末世 34、城市 22、纸本 0(毛边纸) */
const RADIUS = { base: 34, stardust: 34, survival: 34, cyber: 22, paper: 0 };
/* 没有按下记录时的起点:页面右上角那枚 ⋯(故事流 / 卡包页两处) */
const MORE_BTN = '.fx-story__act, .fx-lhd__more';

Component({
  behaviors: [reducedMotionBehavior],
  options: { multipleSlots: false },
  properties: {
    show: { type: Boolean, value: false },
    out: { type: Boolean, value: false },
    look: { type: String, value: '' },
    title: { type: String, value: '' },
    kicker: { type: String, value: '游玩工具' },
  },
  data: { _on: false, _ready: false, _cmd: '', _kind: 'base', _rad: 34, _tear: '' },
  observers: {
    'show, out': function (show, out) {
      if (!this._attached) return;   /* 首次挂载由 attached 接手:还没进节点树时量不到起点 */
      if (show && !out) this._open();
      else if (show && out) this._close();
      else { this._opened = false; this.setData({ _on: false, _cmd: '' }); }
    },
    look(v) { const k = lookKind(v); this.setData({ _kind: k, _rad: RADIUS[k] }); },
  },
  lifetimes: {
    attached() { this._attached = true; if (this.data.show && !this.data.out) this._open(); },
    detached() { this._attached = false; this._seq = (this._seq || 0) + 1; },
  },
  methods: {
    noop() {},
    _open() {
      if (this._opened) return;
      this._opened = true;
      this._seq = (this._seq || 0) + 1;
      const seq = this._seq;
      const kind = lookKind(this.data.look);
      this.setData({ _kind: kind, _rad: RADIUS[kind], _on: false, _ready: false, _cmd: '' }, () => {
        this._origin((from) => {
          if (seq !== this._seq) return;
          this.setData({ _on: true, _ready: true, _cmd: openCmd(seq, from) });
          if (kind === 'paper') this._deckle(seq);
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
      const owner = this.selectOwnerComponent && this.selectOwnerComponent();
      if (!owner || typeof owner.createSelectorQuery !== 'function') { cb(null); return; }
      owner.createSelectorQuery().selectAll(MORE_BTN).boundingClientRect((list) => {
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
    /* 只认点在遮罩本身(原型 e.target === w),卡面上的点按不关 */
    onMask(e) { if (e && e.target && e.target.id !== 'tshMask') return; this.triggerEvent('close', {}); },
    onX() { haptic({ type: 'light', reducedMotion: this.data.reducedMotion }); this.triggerEvent('close', {}); },
    /* morph.wxs 拖拽关闭回调 */
    onDragClose() { this.triggerEvent('close', { drag: true }); },
  },
});
