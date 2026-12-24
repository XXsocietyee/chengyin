'use strict';
/* 详情按需载入真实模型，加载期间或不支持 WebGL 时沿用 13 帧转动图。格子和剪影不请求模型。 */
const model = require('./model.js');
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
  data: { floatMs: FLOAT_MS, live: false, src: '', pos: C.framePos(C.FRONT), up: false, still: false },
  observers: {
    'turn,dark'() { if (this._ready) this._open(); },
    item(id) {
      this._drag = null;
      this._f = C.FRONT;
      if (this._ready) this._open();
      this.setData({ src: id ? C.sprite(id) : '', pos: C.framePos(C.FRONT), still: false });
    },
  },
  lifetimes: {
    ready() { this._ready=true; this._open(); },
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
    detached() { this._ready=false; this._release(); this._gone = true; clearTimeout(this._t); clearInterval(this._iv); if (this._io) this._io.disconnect(); },
  },
  pageLifetimes: {
    hide() { if (this._viewer) this._viewer.touch({}); },
  },
  methods: {
    _release() {
      this._job = null;
      if (this._request) this._request.abort();
      this._request = null;
      if (this._viewer) this._viewer.close(!this._ready);
      this._viewer = null;
      if (this._ready && this.data.live) this.setData({ live:false });
    },
    _open() {
      this._release();
      const { turn, dark, item } = this.data;
      if (!turn || dark || !/^(key|tile|scarf|crutch|candle|shilling)$/.test(item)) return;
      const job = this._job = {};
      const fail = () => { if (job===this._job) this._release(); };
      // 与既有 WebP 同源，只读静态模型，无会话标识。失败保留原序列帧。
      const url = C.sprite('mesh-v1/'+item).replace(/\.webp$/,'.bin');
      this._request = wx.request({ url, responseType:'arraybuffer', timeout:12000, fail,
        success: res => {
          if (job!==this._job) return;
          this._request = null;
          if (res.statusCode!==200) return;
          this.createSelectorQuery().select('.ci__mesh').fields({node:true,size:true}).exec(r => {
            if (job!==this._job) return;
            try {
              this._viewer = model.create(r[0].node,r[0].width,res.data,fail);
              this._drag = null;
              this.setData({live:true});
            } catch (e) { fail(); }
          });
        }
      });
    },
    onSpriteError(e) {
      const { item, src, still } = this.data;
      if (this.data.live || !item || still || e.currentTarget.dataset.src !== src) return;
      this._drag = null;
      this.setData({ src: C.hero(item), still: true });
    },
    onDown(e) {
      if (this._viewer) return this._viewer.touch(e);
      if (!this.data.turn || this.data.still) return;
      const t = e.touches && e.touches[0];
      this._drag = t ? { x: t.clientX, f: this._f } : null;
    },
    onMove(e) {
      if (this._viewer) return this._viewer.touch(e,true);
      const d = this._drag, t = e.touches && e.touches[0];
      if (!d || !t) return;
      const f = C.dragFrame(d.f, t.clientX - d.x);
      if (f === this._f) return;
      this._f = f;
      this.setData({ pos: C.framePos(f) });
    },
    onUp(e) {
      if (this._viewer) this._viewer.touch(e,false,!this.data.reducedMotion && e.type==='touchend');
      this._drag = null;
    },
  },
});
