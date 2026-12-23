// run-open · 开局：两行大字；掷完以后线索推过来 / 收回去 / 分你几点光。盖在 run-duel 上面，不拿画布。
const { createOpen } = require('./engine/flow.js');
const { props } = require('./engine/host.js');
const skin = require('./stub/skin.js');

const clock = { now: () => Date.now(), raf: fn => setTimeout(fn, 16), wait: (ms, fn) => setTimeout(fn, ms), caf: id => clearTimeout(id) };
function screen() {
  try {
    const w = wx.getWindowInfo(), s = w.safeArea;
    return { W: w.windowWidth, H: w.windowHeight, safe: s ? Math.max(0, (w.screenHeight || w.windowHeight) - s.bottom) : 0 };
  } catch (e) { return { W: 390, H: 844, safe: 0 }; }
}

Component({
  properties: {
    show: { type: Boolean, value: false },
    look: { type: String, value: 'stardust' },
    pal: { type: String, value: 'default' },
    run: { type: Object, value: null },        // 服务器给的一局状态，只读
    reduced: { type: Boolean, value: false },
    data: { type: Object, value: {} },         // step: lead 请你掷 | roll 出手了 | after 输赢演完了；hasClue；lead give keep none share clue
    pet: { type: String, value: 'peng' },
    petName: { type: String, value: '' },
    geo: { type: Object, value: null },        // {die, rival, pet, view?}，run-duel 给
  },
  data: { vars: '', mode: '', lead: [], leadText: '', leadSize: 34, bye: false, paper: null, btn: '', hot: false, sparks: [], trails: [] },
  observers: {
    'look, pal': function (look, pal) { const vars = skin.vars(look, pal); if (vars !== this.data.vars) this.setData({ vars }); },
    'show, run, data, geo, look, reduced, pet, petName': function () { this._sync(); },
  },
  lifetimes: {
    attached() {
      this._win = screen();
      this._flow = createOpen({
        clock,
        io: {
          ui: q => this.setData(q),
          cue: (who, act, args) => this.triggerEvent('cue', { who, do: act, args }),
          feel: name => this.triggerEvent('feel', { name }),
          done: d => this.triggerEvent('done', d),
          measure: fn => this.createSelectorQuery().select('.ro__paper').fields({ size: true }).exec(q => fn(q && q[0] ? { w: q[0].width, h: q[0].height } : null)),
        },
      });
      this._sync();
    },
    detached() { if (this._flow) this._flow.free(); this._flow = null; },
  },
  methods: {
    _sync() { if (this._flow) this._flow.update(props(this.data, this._win)); },
    onKeep() { if (this._flow) this._flow.keep(); },
    onHurry() { if (this._flow) this._flow.hurry(); },
  },
});
