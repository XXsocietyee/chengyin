// 正文里的一句声音（规矩、窗外、心）。最多 0.8 秒出完，出完不动。出哪一句是服务器定的。
// data = { k 哪一处, who, text, old 读过了, lit 读的时候是亮的 }；low 生命剩 1、lit 幸运够高、hold 上面盖着别的画面先等着。
const seen = require('./seen.js');
const { lookOf } = require('../../core/look.js');
const M = require('./model.js');

Component({
  behaviors: [seen('.sv')],
  properties: {
    low: { type: Boolean, value: false },
    lit: { type: Boolean, value: false },
  },
  // st：wait 占着位置、还没出 | on 正在出 | still 出完了
  data: { v: null, st: 'wait', jit: 0, lk: 'stardust' },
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
      const again = this._key && this._k === d.k && this.data.st !== 'wait';   // 换了主题，读过的还是读过的
      this._key = key; this._k = d.k; this._stop();
      const cells = M.cells(d.text), at = M.plan(lk, cells.length);
      this.setData({ lk, jit: 0, st: d.old || again ? 'still' : 'wait', v: { who: d.who, label: d.who + '：' + d.text, cells: cells.map((c, i) => ({ i, t: c.t, gap: c.gap, ms: at[i], s: i % 3 })), low: false, lit: M.isLit(d.who, d.lit) } });
      this._watch();
    },
    _play() {
      const { v, reduced, low, lit } = this.data, bright = M.isLit(v.who, lit), shaky = M.isLow(v.who, low);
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
