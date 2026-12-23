const props = require('../../core/props.js');
const ink = require('./ink.js');
const { tone } = require('../../skins/index.js');
const { fillPet } = require('../../core/hint.js');
Component({
  properties: props(),
  data: { rows: [], d: {} },
  observers: { 'data, look, pal, petName'(d, look, pal, name) { d = d || {}; this.setData({ d, rows: [] }); this.draw((d.said || []), look, pal, name); } },
  methods: {
    draw(said, look, pal, name) {
      const rows = said.map((s) => ({ text: s.text, img: '', after: (s.after || []).map((t) => fillPet(t, name)) })); this.setData({ rows });
      said.forEach((s, i) => {
        const c = wx.createOffscreenCanvas({ type: '2d', width: 10, height: 10 }), g = c.getContext('2d'), m = (t, fs) => { g.font = fs + 'px sans-serif'; return g.measureText(t).width; };
        const l = ink.layout(m, s, { fs: s.fs || 26, width: 300 }); c.width = Math.ceil(l.w + 4) * 2; c.height = Math.ceil(l.h) * 2; g.scale(2, 2); ink.paint(g, l, { look, pal, colors: tone(look, pal), p: 1 });
        wx.canvasToTempFilePath({ canvas: c, success: (r) => this.setData({ ['rows[' + i + '].img']: r.tempFilePath, ['rows[' + i + '].st']: 'width:' + c.width / 2 + 'px;height:' + c.height / 2 + 'px' }) });
      });
    },
  },
});
