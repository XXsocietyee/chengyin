// run-open · 开局：两行大字；掷完以后线索推过来 / 收回去 / 分你几点光。盖在 run-duel 上面，不拿画布。
const { createOpen } = require('./engine/flow.js');
const host = require('./engine/host.js');
const tone = require('./engine/tone.js');
const { screen } = require('./screen.js');
const base = require('../../core/base-behavior.js');

// data：step: lead 请你掷 | roll 出手了 | after 输赢演完了；hasClue；lead give keep none share clue
Component({
  options: { virtualHost: true },   // 层级和掷骰那层在同一处比：手机上组件外壳会自成一层
  behaviors: [base],
  properties: host.extra,
  data: { vars: '', back: false, mode: '', lead: [], leadSize: 34, low: false, bye: false, paper: null, dust: [], btn: '', hot: false, sparks: [], trails: [] },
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
          ui: q => this._ui(q),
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
    /* 每帧只送变了的那一两样；换步骤时整份送。字段一个个写出来，检查器才核对得到 */
    _ui(q) {
      const k = Object.keys(q), only = (...a) => k.every(x => a.includes(x)), v = Object.assign({}, this.data, q);
      if (only('paper')) this.setData({ paper: v.paper });
      else if (only('dust')) this.setData({ dust: v.dust });
      else if (only('sparks', 'trails')) this.setData({ sparks: v.sparks, trails: v.trails });
      else this.setData({ back: v.back, mode: v.mode, lead: v.lead, leadSize: v.leadSize, bye: v.bye, paper: v.paper, dust: v.dust, btn: v.btn, hot: v.hot, sparks: v.sparks, trails: v.trails });
    },
    _sync() { if (this._flow) this._flow.update(host.props(this.data, this._win)); },
    onKeep() { if (this._flow) this._flow.keep(); },
    onHurry() { if (this._flow) this._flow.hurry(); },
  },
});
