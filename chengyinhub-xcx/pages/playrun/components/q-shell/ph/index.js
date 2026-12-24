const M = require('./model.js');
const real = { after(ms, fn) { const id = setTimeout(fn, ms); return () => clearTimeout(id); } };
Component({
  properties: { show: Boolean, look: String, pal: String, reduced: Boolean, data: { type: null }, phase: String, receipt: { type: null }, area: { type: null } },
  data: { rows: [] },
  observers: { data(d) { const k = d ? JSON.stringify([d.kind, d.stepId, d.q]) : ''; if (k !== this._k) { this._k = k; this._s = M.fresh(); } this._draw(); }, receipt(r) { this._got(r); } },
  lifetimes: { created() { this._s = M.fresh(); this._clk = this._qsClock || real; }, detached() { if (this._off) this._off(); } },
  methods: {
    _draw() { const d = this.properties.data; if (d) this.setData({ rows: M.rowsOf(d).map((r, i) => ({ k: i, label: r.label, alt: !!r.alt, on: M.picked(d, this._s, r, i) })) }); },
    _got(r) {
      const o = this._r; this._r = r; if (!r || !o || r.seq <= o.seq) return;
      if (r.ok && !r.all) { const d = this.properties.data; if (d.kind === 'sorting') { const a = M.round(d, this._s); if (a) this._off = this._clk.after(0, () => this.triggerEvent('answer', { answer: a })); } return; }
      if (!r.ok) { this._s = M.wrong(this.properties.data, this._s, r.wrong); this._draw(); }
      this.triggerEvent('feel', { name: r.ok ? 'right' : 'wrong' }); if (this._off) this._off();
      this._off = this._clk.after(this.properties.reduced ? 0 : 700, () => this.triggerEvent('settle', { seq: r.seq }));
    },
    onTap(e) {
      const p = this.properties, match = p.data.kind === 'match'; if (p.phase !== 'play' && p.phase !== 'off' && !match) return;
      const x = M.tap(p.data, this._s, Number(e.currentTarget.dataset.i)); this._s = x.s; this._draw(); this.triggerEvent('feel', { name: 'touch' });
      if (x.total) this.triggerEvent('step', { n: x.n, total: x.total });
      if (x.answer) this.triggerEvent('answer', { answer: x.answer });
    },
    demo() {}, skip() { this.triggerEvent('settle', { seq: (this.properties.receipt || {}).seq }); },
  },
});
