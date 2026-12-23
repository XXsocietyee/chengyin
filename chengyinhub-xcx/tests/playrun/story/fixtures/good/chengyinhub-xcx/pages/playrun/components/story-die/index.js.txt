const props = require('../../core/props.js');
const mini = require('../run-card/die-mini.js');
const { tone } = require('../../skins/index.js');
const { hint, fillPet } = require('../../core/hint.js');
Component({
  properties: props(),
  data: { d: {}, text: '', miss: '', label: '' },
  observers: { 'data, petName'(d, name) { d = d || {}; if (d.state !== 'opening') this.lock = false; const won = d.state === 'done' && d.die; this.setData({ d, text: fillPet(d.text, name), miss: won && !d.die.ok ? fillPet(d.miss, name) : '', label: won ? '掷出 ' + d.die.total : '掷骰子' }); if (this.on) this.draw(); if (won && d.die.ok && d.kind === 'mid' && !this.side) { this.side = true; this.triggerEvent('act', { type: 'side-ready' }); } } },
  lifetimes: { ready() { this.on = true; this.draw(); this.eye = this.createIntersectionObserver(); this.eye.relativeToViewport().observe('.die__t', (r) => { if (r.intersectionRatio <= 0 || this.saw || this.data.d.state !== 'idle') return; this.saw = true; this.triggerEvent('act', { type: 'mid-seen' }); if (!this.data.reduced) this.stop = hint(() => this.animate('.die__c', [{ rotate: 0 }, { rotate: 16 }, { rotate: 0 }], 600)); }); }, detached() { this.quiet(); if (this.eye) this.eye.disconnect(); } },
  methods: {
    quiet() { if (this.stop) this.stop(); this.stop = null; },
    draw() { this.createSelectorQuery().select('#die').fields({ node: true, size: true }).exec((r) => { const q = r[0]; if (!q) return; const g = q.node.getContext('2d'), d = this.data.d; q.node.width = 88; q.node.height = 88; g.scale(2, 2); mini.paint(g, { x: 22, y: 22, size: 34, rot: 0 }, d.state === 'done' ? d.die : { total: '', ok: true }, tone(this.data.look, this.data.pal)); }); },
    onTap() { this.quiet(); const d = this.data.d; if (this.lock || d.state !== 'idle') return; this.lock = true; this.createSelectorQuery().select('.die__t').boundingClientRect().exec((r) => { const b = r[0]; this.triggerEvent('act', { type: 'open-roll', payload: { kind: d.kind, from: { x: b.left, y: b.top, w: b.width } } }); }); },
  },
});
