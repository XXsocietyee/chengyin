// 正文里的一句声音（规矩、窗外、心）。读到了才出字，最多 0.8 秒，出完不动。出哪一句是服务器定的，这里只管出。
// data = { k 哪一处, who, text, old 读过了, lit 读的时候是亮的 }；low 生命剩 1、lit 幸运够高、hold 上面盖着别的画面先等着。
const base = require('../../core/base-behavior.js');
const { lookOf } = require('../../core/look.js');
const M = require('./model.js');

Component({
  behaviors: [base],
  properties: {
    run: { type: null, value: null },
    data: { type: null, value: null },
    low: { type: Boolean, value: false },
    lit: { type: Boolean, value: false },
    hold: { type: Boolean, value: false },
  },
  // st：wait 占着位置、还没出 | on 正在出 | still 出完了
  data: { v: null, st: 'wait', jit: 0, lk: 'stardust' },
  observers: {
    'show, look, data, reduced'() { if (this._live) this._sync(); },
    hold() { if (this._live) this._go(); },
  },
  lifetimes: {
    attached() { this._live = true; this._sync(); },
    ready() { this._ready = true; this._watch(); },
    detached() { this._live = false; this._stop(); this._unwatch(); },
  },
  methods: {
    _sync() {
      const d = this.data.data, lk = lookOf(this.data.look);
      if (!this.data.show || !d || !d.text) { this._key = ''; this._stop(); this._unwatch(); this.setData({ v: null }); return; }
      const key = [d.k, d.who, d.text, lk].join('|');
      if (key === this._key) {   // 同一句：正在出的不打断，只有没出过的才因为「读过了」直接落定
        if (d.old && this.data.st === 'wait') { this._unwatch(); this.setData({ st: 'still' }); }
        if (this.data.reduced && this.data.st === 'on') this._end();
        return;
      }
      const again = this._key && this._key.split('|')[0] === d.k && this.data.st !== 'wait';   // 换了主题，读过的还是读过的
      this._key = key; this._stop();
      const cells = M.cells(d.text), at = M.plan(lk, cells.length);
      this.setData({ lk, jit: 0, st: d.old || again ? 'still' : 'wait', v: { who: d.who, label: d.who + '：' + d.text, cells: cells.map((c, i) => ({ i, t: c.t, gap: c.gap, ms: at[i], s: i % 3 })), low: false, lit: M.isLit(d.who, d.lit) } });
      this._seen = false;
      if (this._ready) this._watch();
    },
    _watch() {
      this._unwatch();
      if (!this.data.v || this.data.st !== 'wait') return;
      const io = this._io = this.createIntersectionObserver({ thresholds: [0, 0.5, 1] });
      io.relativeToViewport({ top: -90, bottom: -70 }).observe('.sv', (r) => { this._seen = r.intersectionRatio > 0; if (this._live) this._go(); });
    },
    _unwatch() { if (this._io) this._io.disconnect(); this._io = null; },
    /** 看得见、上面没盖着，才出 */
    _go() {
      const { v, st, hold, reduced, low, lit } = this.data;
      if (!v || st !== 'wait' || hold || !this._seen) return;
      this._unwatch();
      const bright = M.isLit(v.who, lit), shaky = M.isLow(v.who, low);
      this.setData({ st: reduced ? 'still' : 'on', 'v.lit': bright, 'v.low': shaky });
      this.fireAct('heard', { k: this.data.data.k, lit: bright, ms: reduced ? 0 : M.ALL });
      if (reduced) { this.fireDone(); return; }
      this._endT = setTimeout(() => this._end(), M.ALL);
      if (shaky) this._shake(1);
    },
    _shake(n) {
      this._jitT = setTimeout(() => { if (this.data.st !== 'on') return; this.setData({ jit: 1 + (n % 2) }); this._shake(n + 1); }, n === 1 ? 0 : M.JIT);
    },
    _end() { this._stop(); this.setData({ st: 'still', jit: 0 }); this.fireDone(); },
    _stop() { clearTimeout(this._endT); clearTimeout(this._jitT); },
  },
});
