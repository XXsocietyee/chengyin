/* 看得见的后果：掉一颗心、只剩一颗、得一颗星、心回来、掷出 20。盖在哪一屏上都行，自己不挡点击。
   data.event = {id, type:'lose'|'gain'|'last'|'nova', k, from, to, at}；at 是屏幕像素。data.tint、data.bg：题目自己换了字色底色时传。data.over 为真：这道题做完了。
   发出：done {id}、feel {name}、stage {type:'shake'|'dim', ms}（题目自己抖一下、字让开一下，组件碰不到题目）。 */
const { makePlayer } = require('./engine/player.js');
const { rowBox } = require('./engine/plan.js');
const { d } = require('./engine/shape.js');
const { fit } = require('./engine/fit.js');
const { skin } = require('./stub/skin.js');

const svg = (k, col, on) => 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="' + d(k) + '" fill="' + (on ? col : 'none') + '" stroke="' + col + '" stroke-width="1.6"/></svg>');
const NONE = {};

Component({
  properties: {
    show: { type: Boolean, value: false }, look: { type: String, value: 'stardust' }, pal: { type: String, value: 'default' },
    run: { type: Object, value: null }, reduced: { type: Boolean, value: false }, data: { type: Object, value: {} },
    pet: { type: String, value: 'peng' }, petName: { type: String, value: '' }
  },
  data: { say: '', flash: '', red: '', row: null, icons: [], last: false, bye: false, box: null },
  observers: { 'show, look, pal, reduced, data'() { this._sync(); } },
  lifetimes: {
    attached() { this._on = true; this._sync(); },
    detached() { this._on = false; if (this._p) this._p.free(); this._p = null; this._cv = null; clearTimeout(this._ft); }
  },
  methods: {
    play(event) { this._sync(); if (this._p) this._p.push(this._toDesign(event)); },
    over() { if (this._p) this._p.over(); },

    _sync() {
      if (!this._on) return;   // 属性初值的 observer 比 attached 早
      const q = this.data.data || NONE; if (!this._view) this._measure();
      this._skin = skin(this.data.look, this.data.pal, q);
      const now = { skin: this._skin, reduced: this.data.reduced };
      if (!this._p) this._p = makePlayer(Object.assign({ clock: this._clock(), out: this._out(), view: this._view }, now));
      if (q.event) { this._p.set(now); this._p.push(this._toDesign(q.event)); }
      if (this._p) this._p.set(Object.assign({ show: this.data.show, over: !!q.over }, now));
    },
    /* 宽按 390 的设计稿缩放；一排心避开右上角胶囊 */
    _measure() {
      const w = wx.getWindowInfo(), s = w.windowWidth / 390; let right = 106, top = 63;
      try { const m = wx.getMenuButtonBoundingClientRect(); if (m && m.width) { right = (w.windowWidth - m.left + 12) / s; top = (m.top + m.height / 2) / s - 8.5; } } catch (e) { /* 拿不到胶囊就用设计稿的位置 */ }
      this._s = s; this._dpr = w.pixelRatio || 2; this._view = { H: w.windowHeight / s, right, top };
    },
    _toDesign(ev) { return ev && ev.at ? Object.assign({}, ev, { at: { x: ev.at.x / this._s, y: ev.at.y / this._s } }) : ev; },

    /* 有画布就跟着画布走；画布停了、拆了，还有定时器接着，不会卡在半路 */
    _clock() {
      let n = 0; const live = {}, drop = id => { const r = live[id]; if (!r) return; delete live[id]; clearTimeout(r.t); if (r.cv) r.cv.cancelAnimationFrame(r.f); };
      return {
        now: () => Date.now(), set: (fn, ms) => setTimeout(fn, ms), clear: id => clearTimeout(id), caf: drop,
        raf: fn => { const id = ++n, cv = this._cv, go = () => { if (live[id]) { drop(id); fn(); } }, r = live[id] = { t: setTimeout(go, cv ? 100 : 16), cv: null }; if (cv && cv.requestAnimationFrame) { r.cv = cv; r.f = cv.requestAnimationFrame(go); } return id; }
      };
    },
    _out() {
      const px = v => Math.round(v * this._s * 100) / 100, send = (n, v) => this.triggerEvent(n, v);
      return {
        row: r => {
          if (!r) return this.setData({ row: null, icons: [], last: false, bye: false });
          const b = rowBox(r.k, this._view), c = this._skin[r.k]; this._n = b.n;
          this.setData({ row: { k: r.k, x: px(b.x), y: px(b.y), size: px(b.size), gap: px(b.gap), full: svg(r.k, c, true), empty: svg(r.k, c, false) }, icons: this._icons(r.n), last: false, bye: false, say: r.say });
        },
        icon: m => this.setData({ icons: this._icons(m.n, m.pop) }),
        last: v => this.setData({ last: v }), bye: () => this.setData({ bye: true }),
        hit: () => { this.setData({ flash: this.data.flash === 'a' ? 'b' : 'a', red: this._skin.hit }); clearTimeout(this._ft); this._ft = setTimeout(() => this.setData({ flash: '' }), 620); send('stage', { type: 'shake', ms: 300 }); },
        dim: ms => send('stage', { type: 'dim', ms: Math.round(ms) }), feel: name => send('feel', { name }), done: id => send('done', { id }),
        open: (b, cb) => this._open({ x: px(b.x), y: px(b.y), w: px(b.w), h: px(b.h) }, b, cb),
        close: () => { this._cv = null; this._try = 0; if (this._on) this.setData({ box: null }); }
      };
    },
    _icons(n, pop) { return Array.from({ length: this._n }, (_, i) => ({ i, on: i < n, pop: i === pop })); },
    _open(box, b, cb) {
      const no = this._try = (this._try || 0) + 1, dpr = fit(box.w, box.h, this._dpr);
      const use = cv => { cv.width = Math.floor(box.w * dpr); cv.height = Math.floor(box.h * dpr); this._cv = cv; cb({ ctx: cv.getContext('2d'), px: this._s * dpr }); };
      this.setData({ box }, () => {
        if (!this._on || no !== this._try) return;
        if (this._cv) return use(this._cv);
        this.createSelectorQuery().select('#rf-cv').fields({ node: true }).exec(r => { if (!this._on || no !== this._try) return; const cv = r && r[0] && r[0].node; if (cv) use(cv); else cb(null); });
      });
    }
  }
});
