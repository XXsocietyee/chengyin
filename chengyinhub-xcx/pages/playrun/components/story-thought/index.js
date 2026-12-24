// 正文里的念头：读到的那一行（名字、一句话），想通的那一行（想通了、名字）。没有步数，没有说明。
// data = { k, name, text, done 这一行是「想通了」, old 出过了 }；hold 上面盖着别的画面先等着。
const base = require('../../core/base-behavior.js');
const { lookOf } = require('../../core/look.js');
const MS = 420;

Component({
  behaviors: [base],
  properties: {
    run: { type: null, value: null },
    data: { type: null, value: null },
    hold: { type: Boolean, value: false },
  },
  data: { v: null, st: 'wait', lk: 'stardust' },
  observers: {
    'show, look, data, reduced'() { if (this._live) this._sync(); },
    hold() { if (this._live) this._go(); },
  },
  lifetimes: {
    attached() { this._live = true; this._sync(); },
    ready() { this._ready = true; this._watch(); },
    detached() { this._live = false; clearTimeout(this._t); this._unwatch(); },
  },
  methods: {
    _sync() {
      const d = this.data.data;
      if (!this.data.show || !d || !d.name) { this._key = ''; clearTimeout(this._t); this._unwatch(); this.setData({ v: null }); return; }
      const same = this._key === d.k, was = this.data.st;
      this._key = d.k;
      const st = same && was !== 'wait' ? was : d.old ? 'still' : 'wait';
      this.setData({ lk: lookOf(this.data.look), st, v: { done: !!d.done, name: d.name, text: d.done ? '' : d.text || '', label: d.done ? '想通了：' + d.name : d.name + (d.text ? '：' + d.text : '') } });
      if (st !== 'wait') this._unwatch(); else if (!same && this._ready) { this._seen = false; this._watch(); }
    },
    _watch() {
      this._unwatch();
      if (!this.data.v || this.data.st !== 'wait') return;
      const io = this._io = this.createIntersectionObserver({ thresholds: [0, 0.5, 1] });
      io.relativeToViewport({ top: -90, bottom: -70 }).observe('.st', (r) => { this._seen = r.intersectionRatio > 0; if (this._live) this._go(); });
    },
    _unwatch() { if (this._io) this._io.disconnect(); this._io = null; },
    _go() {
      const { v, st, hold, reduced } = this.data;
      if (!v || st !== 'wait' || hold || !this._seen) return;
      this._unwatch();
      this.setData({ st: reduced ? 'still' : 'on' });
      this.fireAct('heard', { k: this.data.data.k, ms: 0 });
      if (reduced) this.fireDone(); else this._t = setTimeout(() => { this.setData({ st: 'still' }); this.fireDone(); }, MS);
    },
  },
});
