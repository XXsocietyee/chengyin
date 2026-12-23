// run-open · 开局：两行大字；掷完以后线索推过来 / 收回去 / 分你几点光。盖在 run-duel 上面，不拿画布。
const { createOpen } = require('./engine/flow.js');
const host = require('./engine/host.js');
const tone = require('./engine/tone.js');
const { screen } = require('./screen.js');
const base = require('../../core/base-behavior.js');

// data：step: lead 请你掷 | roll 出手了 | after 输赢演完了；hasClue；lead give keep none share clue
Component({
  behaviors: [base],
  properties: host.extra,
  data: { vars: '', mode: '', lead: [], leadText: '', leadSize: 34, bye: false, paper: null, btn: '', hot: false, sparks: [], trails: [] },
  observers: {
    'look, pal': function (look, pal) { const vars = tone.vars(look, pal); if (vars !== this.data.vars) this.setData({ vars }); },
    'show, run, data, geo, look, reduced, pet, petName': function () { this._sync(); },
  },
  lifetimes: {
    attached() {
      this._win = screen(); this._clock = host.clock();
      this._flow = createOpen({
        clock: this._clock,
        io: {
          ui: q => this.setData(q),
          cue: (who, act, args) => this.triggerEvent('cue', { who, do: act, args }),
          feel: name => this.fireFeel(name),
          done: d => this.fireDone(d),
          measure: fn => this.createSelectorQuery().select('.ro__paper').fields({ size: true }).exec(q => fn(q && q[0] ? { w: q[0].width, h: q[0].height } : null)),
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
    onKeep() { if (this._flow) this._flow.keep(); },
    onHurry() { if (this._flow) this._flow.hurry(); },
  },
});
