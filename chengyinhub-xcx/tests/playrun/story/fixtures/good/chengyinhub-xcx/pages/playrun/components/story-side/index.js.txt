const props = require('../../core/props.js');
const { hint, fillPet } = require('../../core/hint.js');
Component({
  properties: props(),
  data: { d: {}, lines: [], gift: '', way: null, p: 0 },
  observers: { 'data, petName'(d, name) { d = d || {}; if (d.state !== 'opening') this.lock = false; this.setData({ d, lines: (d.lines || []).map((t) => fillPet(t, name)), gift: fillPet(d.gift, name), way: d.way || null }); } },
  lifetimes: { ready() { if (!this.data.reduced) this.stop = hint(() => this.animate(this.data.way ? '.side__way' : '.side__ln', [{ opacity: 0.35, translateY: 3 }, { opacity: 1, translateY: 0 }], 600)); }, detached() { this.quiet(); } },
  methods: {
    quiet() { if (this.stop) this.stop(); this.stop = null; },
    onOpen() { this.quiet(); if (this.lock || this.data.d.state !== 'idle') return; this.lock = true; this.triggerEvent('feel', { name: 'tap' }); this.triggerEvent('act', { type: 'open-question', payload: { where: 'side' } }); },
    onWay() { this.quiet(); if (this.gone) return; this.gone = true; this.triggerEvent('act', { type: 'next' }); },
    onScroll(e) { if (!this.data.way) return; if (this.gone) return; if (e.atBottom) this.onWay(); },
  },
});
