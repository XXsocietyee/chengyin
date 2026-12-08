'use strict';
/* proto-pop:游玩页的居中弹窗(xfer-20261207 POP 车道,原型 world.css .popw/.pop + popskin.css 每外观一种材质 + spring.js 长出 / 收回)。
 *
 *   <proto-pop show="{{x.show}}" look="{{lookClass}}" kicker="切换章节" title="跳到哪一章？" body="…"
 *              acts="{{[{ text: '好的', value: 1 }, { text: '取消', value: 0, ghost: true }]}}"
 *              reduced-motion="{{reducedMotion}}" bind:action="onX" bind:close="onXClose">可选插槽内容</proto-pop>
 *
 * 材质按 look 换结构(星尘液态玻璃 / 纸本毛边纸 / 末世天气玻璃 / 城市交通卡),随配色变的值读页面 look-tokens.wxss 的 --lkp-*。
 * 关:点遮罩 / ✕ 发 close;按钮发 action(detail.value)。宿主把 show 置 false 后本组件先跑收回动画再卸载。 */
const reducedMotionBehavior = require('../../behaviors/reduced-motion.js');
const { haptic } = require('../../utils/motion.js');
const { tearUrl, rough, lookKind, lookPal } = require('./deckle.js');
const { pressOrigin, openCmd, closeCmd } = require('./origin.js');
const pressOriginBehavior = require('./press.js');

const OUT_MS = 300;   /* 原型 popw.out 0.25s 淡出 + 收回弹簧(k700 c52)大约 0.3s */

Component({
  behaviors: [reducedMotionBehavior, pressOriginBehavior],
  options: { multipleSlots: false },
  properties: {
    show: { type: Boolean, value: false },
    look: { type: String, value: '' },
    kicker: { type: String, value: '' },
    title: { type: String, value: '' },
    body: { type: String, value: '' },
    acts: { type: Array, value: [] },
    closable: { type: Boolean, value: true },
    list: { type: Boolean, value: false },           /* 原型 cls:'pop--list':按钮竖排成一列(切换章节) */
    modal: { type: Boolean, value: false },          /* 原型 o.modal:点遮罩不关 */
    origin: { type: Object, value: null },           /* 显式起点(px 矩形);不给就取刚按下的控件 */
  },
  data: { _on: false, _in: false, _cmd: '', _kind: 'base', _pal: 'default', _tear: '', _rough: [] },
  observers: {
    show(v) { if (!this._attached) return; if (v) this._open(); else this._close(); },
    look(v) { this.setData({ _kind: lookKind(v), _pal: lookPal(v) }); },
  },
  lifetimes: {
    attached() { this._attached = true; if (this.data.show) this._open(); },
    detached() { this._attached = false; this._seq = (this._seq || 0) + 1; if (this._outTimer) clearTimeout(this._outTimer); this._outTimer = null; },
  },
  methods: {
    noop() {},
    _open() {
      if (this._outTimer) { clearTimeout(this._outTimer); this._outTimer = null; }
      this._seq = (this._seq || 0) + 1;
      const kind = lookKind(this.data.look);
      const acts = this.data.acts || [];
      const seed = this._seed || (this._seed = 1 + Math.floor(Math.random() * 1e9));
      this.setData({ _on: true, _in: false, _kind: kind, _pal: lookPal(this.data.look), _rough: kind === 'paper' ? acts.map((a, i) => rough(seed + i + 1)) : [] }, () => {
        const from = this.data.origin || pressOrigin(this);
        const seq = this._seq;
        this.createSelectorQuery().select('.pp').boundingClientRect((r) => {
          if (seq !== this._seq || !this.data._on) return;
          this.setData({ _in: true, _cmd: openCmd(seq, from), _tear: kind === 'paper' && r && r.width ? tearUrl(r.width, r.height, seed) : '' });
        }).exec();
      });
    },
    _close() {
      if (!this.data._on || this._outTimer) return;
      const seq = this._seq;
      this.setData({ _in: false, _cmd: closeCmd(seq) });
      if (this.data.reducedMotion) { this.setData({ _on: false }); return; }
      this._outTimer = setTimeout(() => { this._outTimer = null; if (seq === this._seq && !this.data.show) this.setData({ _on: false }); }, OUT_MS);
    },
    /* 只认点在遮罩本身(原型 e.target === w),弹窗面上的点按不关 */
    onMask(e) { if (this.data.modal || (e && e.target && e.target.id !== 'ppMask')) return; this.triggerEvent('close', {}); },
    /* cy-back-guard:安卓物理返回 / iOS 侧滑 = 关这一层(与点 ✕ 同一条路) */
    onBack() { this.triggerEvent('close', { back: true }); },
    onX() { haptic({ type: 'light', reducedMotion: this.data.reducedMotion }); this.triggerEvent('close', {}); },
    onAct(e) {
      const i = Number(e.currentTarget.dataset.i);
      const a = (this.data.acts || [])[i];
      if (!a || a.disabled) return;   /* 没解锁的章:看得见、点不进(action 只带下标,判定仍在宿主 / 服务端) */
      haptic({ type: 'light', reducedMotion: this.data.reducedMotion });
      this.triggerEvent('action', { value: a.value, index: i });
    },
  },
});
