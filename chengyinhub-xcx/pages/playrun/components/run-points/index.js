// run-points · 分点数：一条横杠分成生命、体力、幸运。盖在 run-duel 上面，不拿画布。
const { createPoints } = require('./engine/flow.js');
const { props } = require('../run-open/engine/host.js');
const skin = require('../run-open/stub/skin.js');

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
    data: { type: Object, value: {} },         // go hp sta luck：换掉默认的字
    pet: { type: String, value: 'peng' },
    petName: { type: String, value: '' },
    geo: { type: Object, value: null },        // {die, rival, pet, view?}，run-duel 给
  },
  data: { vars: '', veil: '', on: false, w: 342, cells: [], cols: [], knobs: [0, 0], knobOn: false, ready: false, sent: false, gone: false, hot: false, hint: false, grab: -1, go: '' },
  observers: {
    'look, pal': function (look, pal) { const vars = skin.vars(look, pal); if (vars !== this.data.vars) this.setData({ vars, veil: skin.veil(look, pal) }); },
    'show, run, data, geo, look, reduced, pet, petName': function () { this._sync(); },
  },
  lifetimes: {
    attached() {
      this._win = screen();
      this._flow = createPoints({
        clock,
        io: {
          ui: q => { this.setData(q); if (q.on) this._measure(); },
          cue: (who, act, args) => this.triggerEvent('cue', { who, do: act, args }),
          feel: name => this.triggerEvent('feel', { name }),
          act: (type, payload) => this.triggerEvent('act', { type, payload }),
          done: d => this.triggerEvent('done', d),
        },
      });
      this._sync();
    },
    detached() { if (this._flow) this._flow.free(); this._flow = null; },
  },
  methods: {
    _sync() { if (this._flow) this._flow.update(props(this.data, this._win)); },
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
