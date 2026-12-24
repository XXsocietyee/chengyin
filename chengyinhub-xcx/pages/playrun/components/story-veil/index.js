// 只在 Skyline 挂，挂两处。cover：跟着那一页一起倒，盖住该没掉的字。edge：钉在屏上不动，盖住两头，倒下去、收起来（off）时让开。
// edge 两头各让多少；img 后面那张底图（没有就用这套外观的底色）；color 盖字用的颜色，不给按配色取；fall 同故事页的 dice.fall。
const { BARS, fade, cut, wave, toneOf } = require('./model.js');
const { skin } = require('../../skins/index.js');
const W = typeof wx !== 'undefined' && wx.worklet ? wx.worklet : null;
const DOWN = 560, UP = 520;   // 同 pages/play/utils/page-fall.js

const meltUp = (p, H) => () => {
  'worklet';
  const q = Math.min(Math.max((p.value - 0.3) / 0.7, 0), 1);
  return { transform: 'translateY(' + ((q * 1.6 - 2.2) * H).toFixed(1) + 'px)' };
};
const slatUp = (p, b) => () => {
  'worklet';
  const k = p.value <= 0.02 ? 0 : Math.min(Math.max(p.value * 1.9 - (1 - b) * 0.9, 0), 1);
  return { transform: 'scaleY(' + k.toFixed(3) + ')' };
};

Component({
  properties: {
    look: { type: String, value: 'stardust' }, pal: { type: String, value: 'default' }, reduced: { type: Boolean, value: false },
    h: { type: Number, value: 0 }, edge: { type: null, value: null }, cover: { type: Boolean, value: false }, off: { type: Boolean, value: false }, img: { type: String, value: '' }, color: { type: String, value: '' }, fall: { type: String, value: '' },
  },
  data: { down: false, pic: '', line: '', tone: '', wave: '', slats: [] },
  observers: {
    'edge, h, img, look, pal': function () { this._edge(); },
    'look, pal, color, cover': function (look, pal, color, cover) {
      const tone = color || toneOf(look, pal);
      if (look !== this._look) { this._look = look; this._p = null; }
      this.setData({ tone, wave: cover && look === 'survival' ? wave(tone) : '', slats: cover && look === 'cyber' ? Array.from({ length: BARS }, (_, i) => i) : [] });
    },
    fall(v) { if (this.data.cover) this._move(v); else this.setData({ down: v.startsWith('down') }); },
  },
  lifetimes: { detached() { this._job = null; } },
  methods: {
    /* 两头。烘好的按位置记着，来回换不重烘；没烘好以前留着上一张 */
    _edge() {
      const { edge: e, h, img, look, pal } = this.data, plain = () => this.setData({ pic: '', line: fade(skin(look, pal).bg, e, h) });
      if (!e || !h) { this._job = null; if (this.data.pic || this.data.line) this.setData({ pic: '', line: '' }); return; }
      if (!img) { this._job = null; plain(); return; }
      const key = [img, e.top, e.bottom, h].join('|'), done = this._done = this._done || {};
      if (this._job === key) return;
      this._job = key;
      const show = (pic) => { if (this._job === key) { if (pic) this.setData({ pic, line: '' }); else { this._job = null; plain(); } } };
      if (done[key]) { show(done[key]); return; }
      let c = null;
      const end = (pic) => { if (c) c.width = c.height = 0; c = null; if (pic) done[key] = pic; show(pic); };
      try {
        c = wx.createOffscreenCanvas({ type: '2d', width: 1, height: 1 });
        const im = c.createImage();
        im.onerror = () => end('');
        im.onload = () => {
          if (this._job !== key) { end(''); return; }
          try {
            c.width = im.width; c.height = im.height; cut(c, im, e, h, look === 'paper');
            wx.canvasToTempFilePath({ canvas: c, fileType: 'png', success: (r) => end(r.tempFilePath), fail: () => end('') });
          } catch (x) { end(''); }
        };
        im.src = img;
      } catch (x) { end(''); }
    },
    _bind() {
      if (this._p || !W || typeof this.applyAnimatedStyle !== 'function') return;
      const { look, h } = this.data;
      this._p = W.shared(0);
      if (look === 'survival') this.applyAnimatedStyle('.sv__melt', meltUp(this._p, h));
      if (look === 'cyber') for (let i = 0; i < BARS; i += 1) this.applyAnimatedStyle('#sl' + i, slatUp(this._p, i / BARS));
    },
    _move(v) {
      this._bind();
      if (!this._p) return;
      const down = v.startsWith('down');
      if (!v || this.data.reduced) { this._p.value = 0; return; }
      if (!down) this._p.value = 1;
      this._p.value = W.timing(down ? 1 : 0, { duration: down ? DOWN : UP, easing: W.Easing.linear });
    },
  },
});
