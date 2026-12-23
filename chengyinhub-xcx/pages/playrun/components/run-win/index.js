// run-win · 分出高下之后的那一下。自己不拿画布：画面是 run-duel 那块掷骰画布上的几层（engine/win.js），这里只接回执、接手指、往外报。
// 用法：<run-win id="win" show look pal reduced run result data="{{ {at:'mid'} }}" binddone bindfeel />
//   先 attach({scene, die, rival, pet, clock, lens, org})，骰子落定、加成算完后把 show 置真（data.landed 是落定那一刻的 clock.now()）。
//   done {at, n, total, ok, again}：again 为真时画面停在能接着重掷的样子，再掷之前调 leave()。
const { playWin, prepareWin } = require('./engine/win.js');
const { read, key } = require('./engine/fields.js');
const say = d => '掷出 ' + d.n + (d.total !== d.n ? '，合计 ' + d.total : '') + (d.ok ? '，过了' : '，没过');
Component({
  properties: {
    show: { type: Boolean, value: false }, look: { type: String, value: 'stardust' }, pal: { type: String, value: 'default' }, reduced: { type: Boolean, value: false },
    run: { type: Object, value: null }, result: { type: Object, value: null }, data: { type: Object, value: null }, pet: { type: String, value: 'peng' }, petName: { type: String, value: '' }
  },
  data: { on: false, label: '' },
  observers: {
    'show, run, result, data': function () { this.play(); },
    look() { if (this._c) this.warm(); }
  },
  lifetimes: { attached() { this._v = -1; this._seen = ''; }, detached() { this.drop(); } },
  methods: {
    attach(c) { this._c = c; this.warm(); this.play(); },
    warm() { const old = this._warm; this._warm = null; try { this._warm = prepareWin({ scene: this._c.scene, look: this.data.look, pal: this.data.pal }); } catch (e) { this._warm = null; } if (old) old.free(); },
    play() {
      const p = this.data, c = this._c, run = p.result || p.run, at = p.data && p.data.at || 'mid'; if (!p.show) { if (p.on) this.setData({ on: false }); return; } if (!c || !run) return;
      const v = Number(run.stateVersion) || 0; if (v < this._v) return;   // 迟到的回执
      const d = read(run, at), k = key(run, at); if (!d || k === this._seen) return;   // 还没掷，或者已经演过
      this._v = v; this._seen = k; this.setData({ on: true, label: say(d) });
      const w = this._w = playWin(Object.assign({}, d, c, { look: p.look, pal: p.pal, reduced: p.reduced, landed: p.data && p.data.landed, feel: name => this.triggerEvent('feel', { name }) }));
      w.promise.then(() => { if (this._w !== w) return; this.setData({ on: false }); this.triggerEvent('done', { at, n: d.n, total: d.total, ok: d.ok, again: d.again }); });
    },
    onTap() { if (this._w) this._w.tap(); },
    skip() { if (this._w) this._w.skip(); },
    leave(ms) { return this._w ? this._w.leave(ms) : Promise.resolve(); },
    drop() { const w = this._w; this._w = null; if (w) w.free(); if (this._warm) this._warm.free(); this._warm = this._c = null; }
  }
});
