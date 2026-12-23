const props = require('../../core/props.js');
const { plan } = require('./model.js');
const ink = require('../story-echo/ink.js');
const mini = require('../run-card/die-mini.js');
const { tone } = require('../../skins/index.js');
const { hint, fillPet } = require('../../core/hint.js');
Component({
  properties: props(),
  data: { d: {}, step: 0, lines: [], fs: 18, gap: 12, hasDie: false },
  lifetimes: { attached() { this.start(); }, ready() { this.paint(); }, detached() { this.clear(); } },
  methods: {
    clear() { clearTimeout(this.t1); clearTimeout(this.t2); if (this.stop) this.stop(); this.stop = null; },
    start() {
      const d = this.data.data || {}, w = wx.getWindowInfo(), die = d.version && d.die || null;
      const lines = (d.lines || []).map((t) => fillPet(t, this.data.petName)), p = plan(lines, w.windowWidth - 56, w.windowHeight, 200);
      this.setData({ d, hasDie: !!die, lines: p.lines, fs: p.fs, gap: p.gap, lost: d.version === 'regret', step: d.said && d.said.text && !this.data.reduced ? 1 : 2 });
      if (p.head.length) this.triggerEvent('act', { type: 'overflow', payload: { lines: p.head } });
      if (this.data.step === 1) this.t1 = setTimeout(() => this.last(), 2400); else this.last();
    },
    last() { if (this.over) return; this.over = true; this.setData({ step: 2 }); this.paint(); this.triggerEvent('done', {}); if (!this.data.reduced) this.stop = hint(() => this.animate('.end__take', [{ scale: [0.97, 0.97] }, { scale: [1, 1] }], 600)); },
    quiet() { if (this.stop) this.stop(); this.stop = null; },
    skip() { this.quiet(); clearTimeout(this.t1); this.last(); },
    paint() {
      const { d, step, look, pal } = this.data, c = tone(look, pal), id = step === 1 ? '#ink' : '#die';
      this.createSelectorQuery().select(id).fields({ node: true, size: true }).exec((r) => {
        const q = r && r[0]; if (!q || !q.node) return; const g = q.node.getContext('2d'); q.node.width = q.width * 2; q.node.height = q.height * 2; g.scale(2, 2);
        if (step === 2) return mini.paint(g, { x: q.width / 2, y: q.height / 2, size: 44, rot: 0 }, d.die, c);
        const m = (t, fs) => { g.font = fs + 'px sans-serif'; return g.measureText(t).width; }, o = { width: q.width - 8, height: q.height - 8, max: 50, min: 18 };
        ink.paint(g, ink.layout(m, d.said, { fs: ink.fit(m, d.said, o), width: o.width }), { look, pal, colors: c, p: 1, cut: d.version === 'regret' });
      });
    },
    onTake() { this.skip(); if (this.took) return; this.took = true; this.triggerEvent('feel', { name: 'take' }); this.triggerEvent('act', { type: 'memento' }); },
  },
});
