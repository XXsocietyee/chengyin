// 故事页后面会动的那一层。图由 story/air.js 烘好放在 air 里，怎么走在 model.js、engine.js。
// WebView 挂一份，在字下面。Skyline 挂两份：under 在字下面；over 在 story-veil 里、字上面，放盖两头的那几片，和闪电、星星、纸上的光（都很淡，压过字也看不出，两头才没有接缝）。
// stop：进题、掷骰、减弱动态；切后台、离开页面自己会停。停了就停在那一帧，不留定时器。
const M = require('./model.js');
const { createEngine } = require('./engine.js');
const clock = require('./clock.js');
const flash = require('./flash.js');
const LEAD = 60;   // 先把那道闪电摆好，隔这么久再亮

Component({
  properties: {
    air: { type: null, value: null }, tilt: { type: String, value: '' }, stop: { type: Boolean, value: false }, part: { type: String, value: '' }, off: { type: Boolean, value: false },
  },
  data: { list: [], s: {}, lean: { x: 0, y: 0 }, sheen: null, on: false },
  observers: {
    air() { this._build(); },
    tilt(v) { this._lean(v); },
    stop() { this._turn(); },
  },
  lifetimes: {
    attached() { this._up = true; this._seen = true; this._build(); },
    detached() { this._up = false; this._quiet(); clearTimeout(this._in); clearTimeout(this._swap); if (this._e) this._e.free(); this._e = null; },
  },
  pageLifetimes: {
    hide() { this._seen = false; this._turn(); },
    show() { this._seen = true; this._turn(); },
  },
  methods: {
    _build() {
      if (!this._up) return;
      const air = this.data.air;
      if (!this._e) this._e = createEngine((out) => { this.setData({ s: Object.assign({}, this.data.s, out) }); });
      this._quiet();
      clearTimeout(this._in);
      if (!air) { this._e.set({}); this._storm = null; this.setData({ list: [], on: false }); return; }
      const m = M.build(air, this.data.part);
      this._storm = m.storm ? M.storm : null;
      this.setData({ list: this._fresh(m.list), sheen: air.k === 'paper' ? M.sheen(air) : null });
      this._e.set(m.tracks);
      this._lean(this.data.tilt);
      if (air.k !== 'paper' && !this.data.on) this._in = setTimeout(() => this.setData({ on: true }), 120);   // 图先装好，再从静的那张化过来
      this._turn();
    },
    _turn() {
      const go = this._up && this._seen && !this.data.stop && !!this.data.air;
      if (!this._e) return;
      clearTimeout(this._swap);
      if (go) { this._ran = true; clock.go(); this._e.go(); this._sky(); } else { this._e.hold(); clock.hold(); this._quiet(); if (this._up && this._seen && this._ran) this._swap = setTimeout(() => { this._ran = false; this.setData({ list: this._fresh(this.data.list) }); }, 80); }
    },
    /* 停稳后换一批没动过的节点：动过的，题盖上来以后引擎还一直接着算，整页跟着重铺（真机 170% 对 53%） */
    _fresh(list) { const n = this._gen = (this._gen || 0) + 1; return list.map((i) => Object.assign({}, i, { u: i.k + '~' + n })); },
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
