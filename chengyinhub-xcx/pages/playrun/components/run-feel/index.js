/* 看得见的后果：扣 HP、只剩 1、得幸运、补回来、掷出 20。盖在哪一屏上都行，自己不挡点击。
   data.event = {id, type:'lose'|'gain'|'last'|'nova', k, from, to, at}；at 是屏幕像素。data.tint、data.bg：题目自己换了字色底色时传。data.over 为真：这道题做完了。data.duel 为真：现在是掷骰画面，nova 不画。
   发出：done {id}、feel {name}。题不抖，字不让。 */
const { makePlayer } = require('./engine/player.js');
const { rowBox, CAP } = require('./engine/plan.js');
const { hpName } = require('../../core/hp.js');
const { tone } = require('./engine/tone.js');
const { hold } = require('../run-open/engine/hold.js');
const { canvasClock } = require('../../core/clock.js');
const { invalidate, pending, afterFrames, beats } = require('../../core/lifetime.js');
const { moveScale, freeCanvas } = require('../../core/canvas.js');
const base = require('../../core/base-behavior.js');

const { css } = require('../run-points/engine/solid.js');
const { dress } = require('../run-points/engine/dress.js');
const NONE = {};

Component({
  options: { virtualHost: true },   // 层级和掷骰那层在同一处比：手机上组件外壳会自成一层
  behaviors: [base],
  properties: { petName: { type: String, value: '' } },
  data: { say: '', drop: '', flash: '', red: '', row: null, bump: 0, bye: false, box: null, away: false },
  observers: { 'show, look, pal, reduced, data, run'() { this._sync(); } },
  lifetimes: {
    attached() { this._on = true; this._sync(); },
    detached() { this._on = false; if (this._p) this._p.free(); this._p = null; this._drop(); if (this._ck) this._ck.free(); this._ck = null; }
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
      const now = { skin: this._skin, reduced: this.data.reduced, duel: !!q.duel, name: hpName(this.data.run, q.hpName), caps: Object.assign({}, CAP, (this.data.run || NONE).caps) }; this._now = now;
      if (!this._p) this._p = makePlayer(Object.assign({ clock: this._clock(), out: this._out(), view: this._view }, now));
      if (q.event) { this._p.set(now); this._p.push(this._toDesign(q.event)); }
      if (this._p) this._p.set(Object.assign({ show: this.data.show, over: !!q.over }, now));
    },
    /* 宽按 390 的设计稿缩放；那一行避开右上角胶囊 */
    _measure() {
      const w = wx.getWindowInfo(), s = w.windowWidth / 390; let right = 106, top = 63;
      try { const m = wx.getMenuButtonBoundingClientRect(); if (m && m.width) { right = (w.windowWidth - m.left + 12) / s; top = (m.top + m.height / 2) / s - 8.5; } } catch (e) { /* 拿不到胶囊就用设计稿的位置 */ }
      this._s = s; this._view = { H: w.windowHeight / s, right, top };
    },
    _toDesign(ev) { return ev && ev.at ? Object.assign({}, ev, { at: { x: ev.at.x / this._s, y: ev.at.y / this._s } }) : ev; },

    /* 有画布就跟着画布走；画布停了、拆了，还有定时器接着，不会卡在半路。整个能停：切后台就停在那一刻 */
    _clock() {
      const slow = canvasClock(null), live = new Map(); let n = 0;
      const drop = id => { const r = live.get(id); if (!r) return; live.delete(id); if (r.off) r.off(); if (r.s) slow.caf(r.s); if (r.fast) r.fast.caf(r.f); };
      const both = {
        now: slow.now, caf: drop, free: () => { [...live.keys()].forEach(drop); slow.free(); },
        raf: fn => {
          const id = ++n, r = { fast: this._fast || null, s: 0, f: 0, off: null }, go = () => { if (live.has(id)) { drop(id); fn(); } }, wait = r.fast ? 100 : 16;
          live.set(id, r);
          if (typeof slow.later === 'function') r.off = slow.later(wait, go);
          else { const due = slow.now() + wait, watch = () => { if (slow.now() >= due) go(); else r.s = slow.raf(watch); }; r.s = slow.raf(watch); }
          if (r.fast) r.f = r.fast.raf(go); return id;
        }
      };
      this._ck = hold(both); return this._ck;
    },
    _drop() {
      if (this._retiring) this._retiring();
      this._retiring = null;
      invalidate(this);
      this._try = (this._try || 0) + 1;
      if (this._fast) this._fast.free();
      freeCanvas(this._cv);
      this._cv = this._fast = null;
    },
    _out() {
      const px = v => Math.round(v * this._s * 100) / 100;
      return {
        row: r => {
          if (!r) return this.setData({ row: null, bye: false, flash: '' });
          const { name, caps } = this._now, b = rowBox(r.k, this._view, name, caps[r.k]);
          this.setData({ drop: '', row: { k: r.k, n: r.n, max: caps[r.k], name: r.k === 'hp' ? name : '', bg: this._skin.own, ink: this._skin.tint, x: px(b.x), y: px(b.y), zoom: this._s }, bump: 0, bye: false, say: r.say });
        },
        icon: m => { if (this.data.row.n === m.n) this.setData({ bump: this.data.bump + 1 }); else this.setData({ 'row.n': m.n }); },
        last: () => {}, bye: () => this.setData({ bye: true }),
        hit: () => {
          const { data, flash } = this.data;
          this._storyLoss = data && data.quiz === false && !data.kit;
          this.setData({ flash: flash === 'a' ? 'b' : 'a', red: this._skin.hit });
        },
        drop: () => {
          const { look, pal, data } = this.data;
          this.setData({ drop: css('hp', this._skin.look, dress(look, pal).light) });
          if (this._storyLoss && data && data.quiz === false && !data.kit) this.triggerEvent('stage', { type: 'shake' });
        },
        feel: name => this.fireFeel(name), done: id => this.fireDone({ id }),
        open: (b, cb) => this._open({ x: px(b.x), y: px(b.y), w: px(b.w), h: px(b.h) }, b, cb),
        close: () => {
          const cv = this._cv;
          this._drop();
          if (this._on) this._retiring = afterFrames(beats, cv, 2, () => {
            this._retiring = null;
            this.setData({ box: null });
          });
        }
      };
    },
    _open(box, b, cb) {
      if (this._retiring) this._retiring();
      this._retiring = null;
      invalidate(this);
      const no = this._try = (this._try || 0) + 1, dpr = moveScale(box.w, box.h);
      const use = cv => { cv.width = Math.floor(box.w * dpr); cv.height = Math.floor(box.h * dpr); if (cv !== this._cv) this._fast = canvasClock(cv); this._cv = cv; cb({ ctx: cv.getContext('2d'), px: this._s * dpr }); };
      this.setData({ box }, () => {
        if (!this._on || no !== this._try) return;
        if (this._cv) return use(this._cv);
        this.createSelectorQuery().select('#rf-cv').fields({ node: true }).exec(pending(this, r => { if (!r || !this._on || no !== this._try) return; const cv = r && r[0] && r[0].node; if (cv) use(cv); else cb(null); }));
      });
    }
  }
});
