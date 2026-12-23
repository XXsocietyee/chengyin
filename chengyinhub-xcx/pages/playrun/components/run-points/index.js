// run-points · 分点数：一条横杠分成生命、体力、幸运。盖在 run-duel 上面，不拿画布。
const { createPoints } = require('./engine/flow.js');
const host = require('../run-open/engine/host.js');
const tone = require('../run-open/engine/tone.js');
const { screen } = require('../run-open/screen.js');
const base = require('../../core/base-behavior.js');

// data：go hp sta luck：换掉默认的字
Component({
  behaviors: [base],
  properties: host.extra,
  data: { vars: '', veil: '', on: false, w: 342, cells: [], cols: [], knobs: [0, 0], knobOn: false, ready: false, sent: false, gone: false, hot: false, hint: false, grab: -1, go: '', paper: null },
  observers: {
    'look, pal': function (look, pal) { const vars = tone.vars(look, pal); if (vars !== this.data.vars) this.setData({ vars, veil: tone.veil(look, pal) }); },
    'show, run, data, geo, look, reduced, pet, petName': function () { this._sync(); },
  },
  lifetimes: {
    attached() {
      this._win = screen(); this._clock = host.clock();
      this._flow = createPoints({
        clock: this._clock,
        io: {
          ui: q => { this.setData(q); if (q.on) this._measure(); },
          cue: (who, act, args) => this.triggerEvent('cue', { who, do: act, args }),
          feel: name => this.fireFeel(name),
          act: (type, payload) => this.fireAct(type, payload),
          done: d => this.fireDone(d),
        },
      });
      this._sync();
    },
    detached() { if (this._flow) this._flow.free(); this._flow = null; if (this._clock) this._clock.free(); this._clock = null; },
  },
  pageLifetimes: {
    hide() { if (this._clock) this._clock.pause(); },
    show() { if (this._clock) this._clock.resume(); },
  },
  methods: {
    _sync() { if (this._flow) this._flow.update(host.props(this.data, this._win)); },
    _measure() { this._left = null; this.createSelectorQuery().select('.rp__bar').boundingClientRect(r => { if (r) this._left = r.left; }).exec(); },
    _x(e) {
      const t = (e.touches && e.touches[0]) || (e.changedTouches && e.changedTouches[0]);
      return t ? t.clientX - (this._left == null ? (this._win.W - this.data.w) / 2 : this._left) : 0;
    },
    onDown(e) { if (this._flow) this._flow.down(this._x(e)); },
    onMove(e) { if (this._flow) this._flow.move(this._x(e)); },
    onUp() { if (this._flow) this._flow.up(false); },
    onCancel() { if (this._flow) this._flow.up(true); },
    onAdd(e) { if (this._flow) this._flow.add(e.currentTarget.dataset.k); },
    onGo() { if (this._flow) this._flow.go(); },
    onHurry() { if (this._flow) this._flow.hurry(); },
    /** 页面知道没交上去时叫一下，玩家马上能再点；不叫也会在八秒后自己放开 */
    fail() { if (this._flow) this._flow.fail(); },
  },
});
