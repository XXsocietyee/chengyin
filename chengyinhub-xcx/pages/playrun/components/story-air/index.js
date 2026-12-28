// 故事页后面会动的那一层。图由 story/air.js 烘好放在 air 里，怎么走在 model.js、engine.js。
// WebView 挂一份，在字下面。Skyline 挂两份：under 在字下面；over 在 story-veil 里、字上面，放盖两头的那几片，和闪电、星星、纸上的光（都很淡，压过字也看不出，两头才没有接缝）。
// stop：进题、掷骰、减弱动态；切后台、离开页面自己会停。停了就停在那一帧，不留定时器。
const M = require('./model.js');
const { createEngine } = require('./engine.js');
const clock = require('./clock.js');
const flash = require('./flash.js');
const sky = require('./sky.js');
const LEAD = 60;   // 先把那道闪电摆好，隔这么久再亮

Component({
  properties: {
    air: { type: null, value: null }, tilt: { type: String, value: '' }, stop: { type: Boolean, value: false }, part: { type: String, value: '' }, off: { type: Boolean, value: false },
  },
  data: { list: [], s: {}, lean: { x: 0, y: 0 }, sheen: null, on: false, sky: false },
  observers: {
    air() { this._build(); },
    tilt(v) { this._lean(v); },
    stop() { this._turn(); },
  },
  lifetimes: {
    attached() { this._up = true; this._seen = true; this._build(); },
    detached() { this._up = false; this._quiet(); this._unbindSky(); sky.hold(this); clearTimeout(this._in); if (this._e) this._e.free(); this._e = null; },
  },
  pageLifetimes: {
    hide() { this._seen = false; this._turn(); },
    show() { this._seen = true; this._turn(); },
  },
  methods: {
    _unbindSky() {
      const bound = this._skyBound;
      if (!bound || !bound.length) return;
      if (typeof this.clearAnimatedStyle === 'function') {
        bound.forEach((sel) => { try { this.clearAnimatedStyle(sel); } catch (_) { /* 老基础库没有 */ } });
      }
      this._skyBound = [];
    },
    _bindSky(air, list) {
      this._unbindSky();
      if (!sky.isSky(this) || !air) return;
      const { clock: c, rest } = sky.ensure();
      const bound = [];
      list.forEach((item) => {
        const up = sky.updaterFor(air, item.k, c, rest);
        if (!up) return;
        const sel = '.sa__k-' + item.k;
        this.applyAnimatedStyle(sel, up);
        bound.push(sel);
      });
      this._skyBound = bound;
    },
    _build() {
      if (!this._up) return;
      const air = this.data.air;
      const useSky = sky.isSky(this);
      if (useSky !== this.data.sky) this.setData({ sky: useSky });
      if (!useSky && !this._e) this._e = createEngine((out) => { this.setData({ s: Object.assign({}, this.data.s, out) }); });
      this._quiet();
      this._unbindSky();
      clearTimeout(this._in);
      if (!air) { if (this._e) this._e.set({}); sky.hold(this); this._storm = null; this.setData({ list: [], on: false }); return; }
      const m = M.build(air, this.data.part);
      this._storm = m.storm ? M.storm : null;
      this.setData({ list: m.list, sheen: air.k === 'paper' ? M.sheen(air) : null }, () => {
        if (useSky && this._up && this.data.air === air) this._bindSky(air, m.list);
      });
      if (!useSky && this._e) this._e.set(m.tracks);
      this._lean(this.data.tilt);
      if (air.k !== 'paper' && !this.data.on) this._in = setTimeout(() => this.setData({ on: true }), 120);   // 图先装好，再从静的那张化过来
      this._turn();
    },
    _turn() {
      const go = this._up && this._seen && !this.data.stop && !!this.data.air;
      if (sky.isSky(this)) {
        if (go) { clock.go(); sky.go(this); this._sky(); } else { clock.hold(); sky.hold(this); this._quiet(); }   // clock 还管雷暴什么时候来
        return;
      }
      if (!this._e) return;
      if (go) { clock.go(); this._e.go(); this._sky(); } else { this._e.hold(); clock.hold(); this._quiet(); }
    },
    _lean(v) {
      if (!this.data.air || this.data.stop) return;
      const l = M.lean(v);
      if (this.data.air.k === 'paper') { const [a, b] = M.light(l.x); this.setData({ lean: l, 's.la': a, 's.lb': b }); } else this.setData({ lean: l });
    },
    /* ---------- 雷暴 ---------- */
    _sky() {
      if (!this._storm || this._next) return;
      const next = this._storm(clock.now());
      const arm = () => {
        const e = next(), { W, flash: g } = this.data.air;
        this._next = setTimeout(() => {
          if (e.kind === 'glow') this.setData({ 's.glow': `transform:translate(${(W * Math.random()).toFixed(1)}px,0)` }); else this.setData({ 's.flash': M.strikeAt(g.w, W) });
          this._next = setTimeout(() => { flash.play(this, '.sa__' + e.kind, e.kind === 'glow' ? [[0, 0.28], [M.GLOW * 1000, 0]] : M.curve(e.beats)); arm(); }, LEAD);
        }, Math.max(8, (e.at - clock.now()) * 1000 - LEAD));
      };
      arm();
    },
    _quiet() { clearTimeout(this._next); this._next = null; if (this._storm) flash.stop(this, ['.sa__glow', '.sa__flash']); },
  },
});
