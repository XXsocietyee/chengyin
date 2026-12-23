// 占位替身。别组的组件合进来以后，在 ../index.json 换掉路径，全换完就删这个目录。
const base = require('../../../core/base-behavior.js');
const { petOf } = require('../../../core/pet.js');
const { moves, lines } = require('./model.js');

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
