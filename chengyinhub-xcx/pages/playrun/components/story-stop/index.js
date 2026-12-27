// 下一站的地图卡：路线、第几站、站名、地址、「我已到达」「怎么走」。照网页 base.html nextCard。
// 只画、只说点了哪个；怎么到站、怎么导航都是故事页原来的。
const base = require('../../core/base-behavior.js');
const { skinVars } = require('../../skins/index.js');

Component({
  behaviors: [base],
  properties: { foot: { type: Number, value: 0 } },   // 卡下面留多少，故事页按两头的控件量好给的
  data: { m: null, on: false, vars: '' },
  observers: { 'show, look, pal, data': function () { this._sync(); } },
  lifetimes: {
    ready() { this._up = true; this._sync(); },
    detached() { this._up = false; clearTimeout(this._t); },
  },
  methods: {
    // 题面回落仍通过 #echo-原节点号 量这一张卡。
    spot(cb) { this.createSelectorQuery().select('.stop-anchor').boundingClientRect(r => cb(this._up && r && r.width ? r : null)).exec(); },
    where() { return new Promise(ok => this.spot(r => ok(r && { top: r.top, x: r.left, y: r.top, drawn: true }))); },
    _sync() {
      if (!this._up) return;
      const card = this.properties.data;
      if (card && card.card) {
        if (this._card === card.id && this._done === card.done) return;
        this._card = card.id; this._done = card.done;
        clearTimeout(this._t);
        const fold = card.fold && !this.properties.reduced;
        this.setData({ small: !!card.done && !fold });
        if (fold) this._t = setTimeout(() => { if (this._up && this._card === card.id && this._done) this.setData({ small: true }); }, 24);
        return;
      }
      const p = this.properties, d = p.show && p.data && p.data.name ? p.data : null, skin = p.look + p.pal;
      if (!d) { if (this.data.m) this.setData({ m: null, on: false }); this._id = ''; return; }
      if (skin !== this._skin) { this._skin = skin; this.setData({ vars: skinVars(p.look, p.pal) }); }
      const fresh = this._id !== String(d.id);
      this._id = String(d.id);
      // hold：成品图还没飞回来，先占着位置不出来
      const on = !d.hold && !fresh && this.data.on;
      this.setData({ m: d, on }, () => {
        clearTimeout(this._t);
        if (d.hold || on) return;
        if (p.reduced || !fresh) this.setData({ on: true });
        else this._t = setTimeout(() => { if (this._up) this.setData({ on: true }); }, 16);
      });
    },
    _say(type) { this.fireFeel('press'); this.fireAct(type, { id: this.data.m.id }); },
    tap() { this.arrive(); },
    arrive() { if (this.data.on) this._say('stop-arrive'); },
    map() { if (this.data.on) this._say('stop-map'); },
    how() { if (this.data.on) this._say('stop-how'); },
  },
});
