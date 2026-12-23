const props = require('../../core/props.js');
const M = require('./model.js');
const { face } = require('./face.js');
const { share } = require('./share.js');
const { tone } = require('../../skins/index.js');
const { hint } = require('../../core/hint.js');
Component({
  properties: props(),
  data: { d: {}, st: '', busy: false, label: '' },
  lifetimes: { attached() { const w = wx.getWindowInfo(), k = Math.min(1.1, (w.windowWidth - 40) / M.W, (w.windowHeight - 40 - 3 * 54) / M.H); this.setData({ st: 'width:' + M.W * k + 'px;height:' + M.H * k + 'px' }); }, ready() { this.draw(); if (!this.data.reduced) this.stop = hint(() => this.animate('.card__f', [{ rotateY: 0 }, { rotateY: 14 }, { rotateY: 0 }], 700)); }, detached() { this.quiet(); } },
  observers: { data(d) { d = d || {}; this.setData({ d, label: [(d.said || {}).text || d.closing, d.title, d.endingName].filter(Boolean).join('，') }); } },
  methods: {
    quiet() { if (this.stop) this.stop(); this.stop = null; },
    draw() {
      this.createSelectorQuery().select('#face').fields({ node: true, size: true }).exec((r) => {
        const q = r[0]; if (!q) return; const c = q.node, g = c.getContext('2d'), d = this.data.d, k = q.width * 2 / M.W; c.width = q.width * 2; c.height = q.height * 2;
        const one = (s) => new Promise((ok) => { if (!s) return ok(null); const i = c.createImage(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = s; });
        Promise.all([one(d.photo), one(d.pet && d.pet.img)]).then(([photo, pet]) => { g.setTransform(k, 0, 0, k, 0, 0); face(g, d, tone(this.data.look, this.data.pal), { photo, pet }); });
      });
    },
    onAct(e) {
      this.quiet(); const type = e.currentTarget.dataset.type; if (type !== 'share') return this.triggerEvent('act', { type });
      if (this.busy) return; this.busy = true; this.setData({ busy: true });
      const end = () => { this.busy = false; this.setData({ busy: false }); };
      share(this.data.d, tone(this.data.look, this.data.pal)).then((path) => { end(); this.triggerEvent('act', { type: 'share', payload: { path } }); }, end);
    },
  },
});
