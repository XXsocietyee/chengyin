// 只在 Skyline 挂，挂两处。cover：跟着那一页一起倒，盖住该没掉的字。edge：钉在屏上不动，盖住两头，倒下去、收起来（off）时让开。
// edge 两头各让多少；img 后面那张底图（没有就用纯色）；color 盖字用的颜色，不给按配色取；fall 同故事页的 dice.fall。
const { BARS, bands, paint, wave, toneOf } = require('./model.js');
const styles = require('../story-air/styles.js');
const W = typeof wx !== 'undefined' && wx.worklet ? wx.worklet : null;
const DOWN = 560, UP = 520;   // 同 pages/play/utils/page-fall.js

const meltUp = (p, H) => () => {
  'worklet';
  const q = Math.min(Math.max((p.value - 0.3) / 0.7, 0), 1);
  return { transform: 'translateY(' + ((q * 1.6 - 2.2) * H).toFixed(1) + 'px)' };
};
// 数同 model.js 的 sheet；这一段在界面线程跑，叫不到它
const paperUp = (g, y, h, H) => () => {
  'worklet';
  const q = (((y + g.top.value + g.gy.value * 4) % (H * 2)) + H * 2) % (H * 2), back = q >= H;
  return { transform: 'translate(' + (g.gx.value * -4).toFixed(1) + 'px,' + (-Math.min(back ? q - H : q, H - h)).toFixed(1) + 'px) scaleY(' + (back ? -1 : 1) + ')' };
};
const slatUp = (p, b) => () => {
  'worklet';
  const k = p.value <= 0.02 ? 0 : Math.min(Math.max(p.value * 1.9 - (1 - b) * 0.9, 0), 1);
  return { transform: 'scaleY(' + k.toFixed(3) + ')' };
};

Component({
  properties: {
    look: { type: String, value: 'stardust' }, pal: { type: String, value: 'default' }, reduced: { type: Boolean, value: false },
    h: { type: Number, value: 0 }, edge: { type: null, value: null }, low: { type: Boolean, value: false } /* 故事页：宠物站在右下角也只在最底下淡一小条，edge.bottom 只管垫多高 */, cover: { type: Boolean, value: false }, off: { type: Boolean, value: false }, img: { type: String, value: '' }, fit: { type: String, value: '' }, color: { type: String, value: '' }, fall: { type: String, value: '' },
    air: { type: null, value: null }, tilt: { type: String, value: '' }, stop: { type: Boolean, value: false },   // 会动的那一层，见 story-air
  },
  data: { down: false, bands: [], tone: '', wave: '', slats: [] },
  lifetimes: {
    detached() {
      this._gone = true;
      this._release();
      this._g = null;
    },
  },
  observers: {
    'edge, low, h, img, fit, air, tone': function (edge, low, h, img, fit, air, tone) { const { look } = this.data; this.setData({ bands: edge && h ? paint(bands(low ? { top: edge.top, bottom: 0 } : edge, h), { look, H: h, img, fit, tone, air }) : [] }, () => this._roll()); },
    'look, pal, color, cover': function (look, pal, color, cover) {
      const tone = color || toneOf(look, pal);
      if (look !== this._look) { this._release(); this._look = look; }
      this.setData({ tone, wave: cover && look === 'survival' ? wave(tone) : '', slats: cover && look === 'cyber' ? Array.from({ length: BARS }, (_, i) => i) : [] });
    },
    fall(v) { if (this.data.cover) this._move(v); else this.setData({ down: v.startsWith('down') }); },
  },
  methods: {
    _release() {
      styles.free(this);
      if (this._p && W.cancelAnimation) W.cancelAnimation(this._p);
      this._p = null;
      this._rolled = '';
    },
    /** 纸本：两头那几条跟着正文滚。g = 故事页滚到哪、手机歪多少的共享变量（story-sky.js） */
    follow(g) { this._g = g; this._roll(); },
    _roll() {
      if (this.data.fit) { this._rolled = ''; return; }   // 场景图钉在屏上，不跟着滚
      const { bands: list, look, h } = this.data, key = JSON.stringify(list.map((b) => [b.y, b.h]));
      if (this._gone || !this._g || look !== 'paper' || !list.length || !list[0].im || key === this._rolled || typeof this.applyAnimatedStyle !== 'function') return;
      this._rolled = key;
      list.forEach((b, i) => styles.bind(this, '#sv' + i, paperUp(this._g, b.y, b.h, h)));
    },
    _bind() {
      if (this._gone || this._p || !W || typeof this.applyAnimatedStyle !== 'function') return;
      const { look, h } = this.data;
      this._p = W.shared(0);
      if (look === 'survival') styles.bind(this, '.sv__melt', meltUp(this._p, h));
      if (look === 'cyber') for (let i = 0; i < BARS; i += 1) styles.bind(this, '#sl' + i, slatUp(this._p, i / BARS));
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
