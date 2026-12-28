// 下一站的地图卡：路线、第几站、站名、地址、「我已到达」「怎么走」。照网页 base.html nextCard。
// 只画、只说点了哪个；怎么到站、怎么导航都是故事页原来的。
const base = require('../../core/base-behavior.js');
const { skinVars } = require('../../skins/index.js');

Component({
  behaviors: [base],
  properties: { foot: { type: Number, value: 0 } },   // 卡下面留多少，故事页按两头的控件量好给的
  data: { m: null, on: false, vars: '', compact: false, lineStyle: '' },
  observers: { 'show, look, pal, data, reduced': function () { this._sync(); } },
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
        // 回落占位与确认共用 id、done。纯文字不占图片框，回看、题面和成品仍用原插槽。
        const same = this._card === card.id, reduced = this.properties.reduced;
        const art = card.type && (card.bits?.length || card.holes?.length || ['branch', 'match', 'classify'].includes(card.type));
        const compact = !!(card.done && !card.lead && !card.img && !card.review && !art && !card.told?.length &&
          (!card.fold || card.doneLabel || card.result || card.line));
        if (same && this._done === card.done && this.data.compact === compact && this._reduced === reduced) return;
        const fold = card.fold && !reduced;
        const collapse = compact && !reduced && (card.fold || same && !this._done) && !(same && this.data.compact);
        const height = same && this.data.small ? 454 : card.place ? 808 : 715;
        const small = !!card.done && (!fold || !!(same && this.data.small));
        this._card = card.id; this._done = card.done; this._reduced = reduced;
        clearTimeout(this._t);
        this.setData({ compact, small, lineStyle: collapse ? 'height:' + height + 'rpx' : '' });
        if (collapse || (fold && !small)) this._t = setTimeout(() => {
          if (!this._up || this._card !== card.id || !this._done) return;
          // 37rpx × 1.4，收完交还正文自然行高，不再给后文占位。
          this.setData({ small: true, lineStyle: collapse ? 'height:51.8rpx;transition:height .5s cubic-bezier(.3,.8,.2,1)' : '' });
          if (collapse) this._t = setTimeout(() => {
            if (this._up && this._card === card.id) this.setData({ lineStyle: '' });
          }, 500);
        }, 24);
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
