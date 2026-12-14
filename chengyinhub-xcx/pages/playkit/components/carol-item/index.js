'use strict';
/* 圣诞颂歌的一件东西(业主 2026-12-14 第五版):13 帧转动图。平时停在正面那一帧,慢慢上下漂、轻轻摆(不自己转),
 * 底下的影子跟着一大一小;turn 时手指按住左右拖才转(每 14px 一帧,-35° 到 +35°),松手停在那一面接着漂。
 * 减少动态效果:不漂。dark = 没拾到(黑影);flat = 格子里(不画影子)。图在 OSS,不进包。 */
const C = require('../../utils/carol-items.js');
const FLOAT_MS = 5200;

Component({
  properties: {
    item: { type: String, value: '' },
    size: { type: Number, value: 200 },   // rpx
    turn: { type: Boolean, value: false },
    dark: { type: Boolean, value: false },
    flat: { type: Boolean, value: false },
    delay: { type: Number, value: 0 },    // 漂浮错开的相位(秒,负数)
    reducedMotion: { type: Boolean, value: false },
  },
  data: { floatMs: FLOAT_MS, src: '', pos: C.framePos(C.FRONT), up: false, still: false },
  observers: {
    item(id) {
      this._drag = null;
      this._f = C.FRONT;
      this.setData({ src: id ? C.sprite(id) : '', pos: C.framePos(C.FRONT), still: false });
    },
  },
  lifetimes: {
    attached() {
      this._f = C.FRONT;
      if (this.data.item && !this.data.src) this.setData({ src: C.sprite(this.data.item) });
      if (this.data.reducedMotion) return;
      // 漂浮:每 5.2s 换一个端点;delay(负秒)错开各件的节奏
      // 看不见(背包收起、翻到别页)就不换端点:不在后台每 5.2s setData
      this._io = this.createIntersectionObserver().relativeToViewport();
      this._io.observe('.ci', (r) => { this._vis = r.intersectionRatio > 0; });
      const flip = () => { if (!this._gone && this._vis) this.setData({ up: !this.data.up }); };
      this._t = setTimeout(() => { flip(); this._iv = setInterval(flip, FLOAT_MS); }, 30 + (Math.abs(Number(this.data.delay) || 0) * 1000) % FLOAT_MS);
    },
    detached() { this._gone = true; clearTimeout(this._t); clearInterval(this._iv); if (this._io) this._io.disconnect(); },
  },
  methods: {
    onSpriteError(e) {
      const { item, src, still } = this.data;
      if (!item || still || e.currentTarget.dataset.src !== src) return;
      this._drag = null;
      this.setData({ src: C.hero(item), still: true });
    },
    onDown(e) {
      if (!this.data.turn || this.data.still) return;
      const t = e.touches && e.touches[0];
      this._drag = t ? { x: t.clientX, f: this._f } : null;
    },
    onMove(e) {
      const d = this._drag, t = e.touches && e.touches[0];
      if (!d || !t) return;
      const f = C.dragFrame(d.f, t.clientX - d.x);
      if (f === this._f) return;
      this._f = f;
      this.setData({ pos: C.framePos(f) });
    },
    onUp() { this._drag = null; },
  },
});
