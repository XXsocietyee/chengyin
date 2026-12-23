const props = require('../../core/props.js');
Component({
  properties: props(),
  data: { open: false, lid: '', h: 220, d: {} },
  observers: { data(d) { d = d || {}; this.setData({ d, h: d.h || 220 }); if (d.seen || this.data.reduced) this.finish(!!d.seen); } },
  methods: {
    finish(quiet) { if (this.p >= 1) return; this.p = 1; this.setData({ open: true, lid: '' }); if (!quiet) this.triggerEvent('act', { type: 'pic-seen', payload: { id: (this.data.d || {}).id } }); },
    onScroll(e) {
      if (this.p >= 1) return;
      const t = Math.max(0, Math.min(1, (0.84 - e.y / e.viewH) / 0.36));
      if (t <= (this.p || 0)) return;
      if (t >= 1) return this.finish();
      this.p = t; this.setData({ lid: 'transform:translateY(' + (-t * 100).toFixed(1) + '%)' });
    },
    onError() { this.finish(true); },
  },
});
