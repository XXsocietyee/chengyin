// 只在 Skyline 挂，挂两处。cover：跟着那一页一起倒，盖住该没掉的字。edge：钉在屏上不动，盖住两头，倒下去、收起来（off）时让开。
// edge 两头各让多少；img 后面那张底图（没有就用纯色）；paper 纸本那张会滚的纸（story-paper.js），有它就不看 img，每一条铺同一张纸；color 盖字用的颜色，不给按配色取；fall 同故事页的 dice.fall。
const { BARS, STEPS, PAPER, bands, wave, toneOf } = require('./model.js');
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

const rollBy = (top, roll) => () => {
  'worklet';
  return { transform: 'translateY(' + (-(((top.value % roll) + roll) % roll)).toFixed(1) + 'px)' };
};

Component({
  properties: {
    look: { type: String, value: 'stardust' }, pal: { type: String, value: 'default' }, reduced: { type: Boolean, value: false },
    h: { type: Number, value: 0 }, edge: { type: null, value: null }, cover: { type: Boolean, value: false }, off: { type: Boolean, value: false }, img: { type: String, value: '' }, paper: { type: null, value: null }, fit: { type: String, value: '' }, color: { type: String, value: '' }, fall: { type: String, value: '' },
  },
  data: { down: false, bands: [], tone: '', wave: '', slats: [] },
  observers: {
    'edge, h, paper': function (e, h, paper) { this.setData({ bands: e && h ? bands(e, h, paper ? PAPER : STEPS) : [] }, () => { if (paper && this._top) this.follow(this._top, paper.roll); }); },   // 控件晚到、两头挪了，条是新的，要重挂
    'look, pal, color, cover': function (look, pal, color, cover) {
      const tone = color || toneOf(look, pal);
      if (look !== this._look) { this._look = look; this._p = null; }
      this.setData({ tone, wave: cover && look === 'survival' ? wave(tone) : '', slats: cover && look === 'cyber' ? Array.from({ length: BARS }, (_, i) => i) : [] });
    },
    fall(v) { if (this.data.cover) this._move(v); else this.setData({ down: v.startsWith('down') }); },
  },
  methods: {
    onPaper() { if (this._top || this._told) return; this._told = true; this.triggerEvent('paper'); },
    /** 纸跟着正文滚：top 是页面的滚动位置，roll 一圈多高。每一条里都是同一张纸的一截 */
    follow(top, roll) {
      if (!W || typeof this.applyAnimatedStyle !== 'function') return;
      this._top = top;
      this.data.bands.forEach((b, i) => this.applyAnimatedStyle('#pp' + i, rollBy(top, roll)));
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
