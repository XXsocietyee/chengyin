/* 看得见的后果：掉一颗心、只剩一颗、得一颗星、心回来、掷出 20。盖在哪一屏上都行，自己不挡点击。
   data.event = {id, type:'lose'|'gain'|'last'|'nova', k, from, to, at}；at 是屏幕像素。data.tint、data.bg：题目自己换了字色底色时传。data.over 为真：这道题做完了。data.duel 为真：现在是掷骰画面，nova 不画。
   发出：done {id}、feel {name}、stage {type:'shake'|'dim', ms}（题目自己抖一下、字让开一下，组件碰不到题目）。 */
const { makePlayer } = require('./engine/player.js');
const { rowBox, CAP } = require('./engine/plan.js');
const { d } = require('./engine/shape.js');
const { hpName } = require('../../core/hp.js');
const { tone } = require('./engine/tone.js');
const { hold } = require('../run-open/engine/hold.js');
const { canvasClock } = require('../../core/clock.js');
const { fitScale, freeCanvas } = require('../../core/canvas.js');
const { createQuake } = require('../../core/quake.js');
const base = require('../../core/base-behavior.js');

const svg = (k, col, on) => 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="' + d(k) + '" fill="' + (on ? col : 'none') + '" stroke="' + col + '" stroke-width="1.6"/></svg>');
const NONE = {};

Component({
  options: { virtualHost: true },   // 层级和掷骰那层在同一处比：手机上组件外壳会自成一层
  behaviors: [base],
  properties: { petName: { type: String, value: '' } },
  data: { say: '', flash: '', red: '', row: null, icons: [], bump: 0, bye: false, box: null, away: false, quake: '' },
  observers: { 'show, look, pal, reduced, data, run'() { this._sync(); } },
  lifetimes: {
    attached() { this._on = true; this._sync(); },
    detached() { this._on = false; if (this._quake) this._quake.free(); if (this._p) this._p.free(); this._p = null; this._drop(); if (this._ck) this._ck.free(); this._ck = null; }
  },
  pageLifetimes: {
    hide() { if (this._ck) this._ck.pause(); this.setData({ away: true }); },
    show() { if (this._ck) this._ck.resume(); this.setData({ away: false }); }
  },
  methods: {
    play(event) { this._sync(); if (this._p) this._p.push(this._toDesign(event)); },
    over() { if (this._p) this._p.over(); },

    _sync() {
      if (!this._on) return;   // 属性初值的 observer 比 attached 早
      const q = this.data.data || NONE; if (!this._view) this._measure();
      this._skin = tone(this.data.look, this.data.pal, q);
      const now = { skin: this._skin, reduced: this.data.reduced, duel: !!q.duel, name: hpName(this.data.run, q.hpName), max: ((this.data.run || NONE).caps || NONE).hp || CAP.hp }; this._hp = now;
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

    /* 有画布就跟着画布走；画布停了、拆了，还有定时器接着，不会卡在半路。整个能停：切后台就停在那一刻 */
    _clock() {
      const slow = canvasClock(null), live = new Map(); let n = 0;
      const drop = id => { const r = live.get(id); if (!r) return; live.delete(id); slow.caf(r.s); if (r.fast) r.fast.caf(r.f); };
      const both = {
        now: slow.now, caf: drop, free: () => { [...live.keys()].forEach(drop); slow.free(); },
        raf: fn => {
          const id = ++n, r = { fast: this._fast || null, s: 0, f: 0 }, go = () => { if (live.has(id)) { drop(id); fn(); } }, due = slow.now() + (r.fast ? 100 : 0);
          live.set(id, r); const watch = () => { if (slow.now() >= due) go(); else r.s = slow.raf(watch); }; r.s = slow.raf(watch);
          if (r.fast) r.f = r.fast.raf(go); return id;
        }
      };
      this._ck = hold(both); return this._ck;
    },
    _shaker() { return this._quake || (this._quake = createQuake(quake => { if (this._on) this.setData({ quake }); })); },
    _drop() { if (this._fast) this._fast.free(); freeCanvas(this._cv); this._cv = this._fast = null; },
    _out() {
      const px = v => Math.round(v * this._s * 100) / 100, send = (n, v) => this.triggerEvent(n, v);
      return {
        row: r => {
          if (!r) return this.setData({ row: null, icons: [], bye: false, flash: '' });
          const h = this._hp, b = rowBox(r.k, this._view, h.name, h.max), c = this._skin[r.k]; this._n = b.n || 0;
          if (r.k === 'hp') return this.setData({ row: { k: 'hp', n: r.n, max: h.max, name: h.name, bg: this._skin.own, ink: this._skin.tint, x: px(b.x), y: px(b.y), zoom: this._s }, icons: [], bump: 0, bye: false, say: r.say });
          this.setData({ row: { k: r.k, x: px(b.x), y: px(b.y), size: px(b.size), gap: px(b.gap), full: svg(r.k, c, true), empty: svg(r.k, c, false) }, icons: this._icons(r.n), bye: false, say: r.say });
        },
        icon: m => { const w = this.data.row; if (w && w.k === 'hp') this.setData(w.n === m.n ? { bump: this.data.bump + 1 } : { 'row.n': m.n }); else this.setData({ icons: this._icons(m.n, m.pop) }); },
        last: () => {}, bye: () => this.setData({ bye: true }),
        hit: () => { this.setData({ flash: this.data.flash === 'a' ? 'b' : 'a', red: this._skin.hit }); if ((this.data.data || NONE).quiz && !this.data.reduced) this._shaker().go(); send('stage', { type: 'shake', ms: 300 }); },
        dim: ms => send('stage', { type: 'dim', ms: Math.round(ms) }), feel: name => this.fireFeel(name), done: id => this.fireDone({ id }),
        open: (b, cb) => this._open({ x: px(b.x), y: px(b.y), w: px(b.w), h: px(b.h) }, b, cb),
        close: () => { this._drop(); this._try = 0; if (this._on) this.setData({ box: null }); }
      };
    },
    _icons(n, pop) { return Array.from({ length: this._n }, (_, i) => ({ i, on: i < n, pop: i === pop })); },
    _open(box, b, cb) {
      const no = this._try = (this._try || 0) + 1, dpr = fitScale(box.w, box.h, Math.min(2, this._dpr));   // 原型就是 2 倍
      const use = cv => { cv.width = Math.floor(box.w * dpr); cv.height = Math.floor(box.h * dpr); if (cv !== this._cv) this._fast = canvasClock(cv); this._cv = cv; cb({ ctx: cv.getContext('2d'), px: this._s * dpr }); };
      this.setData({ box }, () => {
        if (!this._on || no !== this._try) return;
        if (this._cv) return use(this._cv);
        this.createSelectorQuery().select('#rf-cv').fields({ node: true }).exec(r => { if (!this._on || no !== this._try) return; const cv = r && r[0] && r[0].node; if (cv) use(cv); else cb(null); });
      });
    }
  }
});
