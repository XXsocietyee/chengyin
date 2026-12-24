// 测试用的替身：真组件要画布，流程测试只要按钮。不进包。
const base = require('../../../core/base-behavior.js');
const { petOf } = require('../../../core/pet.js');
const { moves, lines } = require('./moves.js');

const keyed = (list) => list.map((t, k) => ({ k, t }));   // wx:key 要取得到、不重复
Component({
  behaviors: [base],
  properties: { page: { type: Object, value: null }, part: { type: String, value: '' }, result: { type: Object, value: null }, mode: { type: String, value: '' } },
  data: { rows: [], btns: [], small: false },
  observers: { 'run, data, page, pet'() { this._draw(); } },
  lifetimes: { attached() { this._on = true; this._draw(); } },
  methods: {
    _draw() {
      const part = this.dataset.part;
      const d = this.data.data || this.data.page || {};
      if (!this._on || !this.data.run) return;
      this._moves = moves(part, d, this.data.run);
      if (part === 'run-feel') { this._moves.forEach((m) => this.fireDone(m.detail)); return; }
      this.setData({ small: part === 'run-pet', rows: keyed(lines(part, d, this.data.run)), btns: keyed(this._moves.map((m) => (part === 'run-pet' ? petOf(this.data.pet).name : m.text))) });
    },
    onTap(e) {
      const m = this._moves[e.currentTarget.dataset.i];
      if (!m) return;
      if (m.on === 'act') this.fireAct(m.name, m.payload); else this.fireDone(m.detail);
    },
  },
});
