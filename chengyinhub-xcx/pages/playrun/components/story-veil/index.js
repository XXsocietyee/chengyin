// 只在 Skyline 挂。edge 两头各让多少；img 后面那张底图（没有就用纯色）；color 盖字用的颜色，不给按配色取；fall 同故事页的 dice.fall。
const { BARS, bands, wave, toneOf } = require('./model.js');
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
    h: { type: Number, value: 0 }, edge: { type: null, value: null }, img: { type: String, value: '' }, color: { type: String, value: '' }, fall: { type: String, value: '' },
  },
  data: { bands: [], tone: '', wave: '', slats: [] },
  observers: {
    'edge, h': function (e, h) { this.setData({ bands: e && h ? bands(e, h) : [] }); },
    'look, pal, color': function (look, pal, color) {
      const tone = color || toneOf(look, pal);
      if (look !== this._look) { this._look = look; this._p = null; }
      this.setData({ tone, wave: look === 'survival' ? wave(tone) : '', slats: look === 'cyber' ? Array.from({ length: BARS }, (_, i) => i) : [] });
    },
    fall(v) { this._move(v); },
  },
  methods: {
    _bind() {
      if (this._p || !W || typeof this.applyAnimatedStyle !== 'function') return;
      const { look, h } = this.data;
      this._p = W.shared(0);
      if (look === 'survival') this.applyAnimatedStyle('.sv__melt', meltUp(this._p, h));
      if (look === 'cyber') for (let i = 0; i < BARS; i += 1) this.applyAnimatedStyle('#sl' + i, slatUp(this._p, i / BARS));
    },
    _move(v) {
      if (!this.data.wave && !this.data.slats.length) return;
      this._bind();
      if (!this._p) return;
      const down = v.startsWith('down');
      if (!v || this.data.reduced) { this._p.value = 0; return; }
      if (!down) this._p.value = 1;
      this._p.value = W.timing(down ? 1 : 0, { duration: down ? DOWN : UP, easing: W.Easing.linear });
    },
  },
});
