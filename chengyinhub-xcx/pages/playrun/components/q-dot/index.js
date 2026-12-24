// 选择题 · 圆形句号（星尘、末世）。只做接线：手和状态在 engine/model.js，画法在 engine/draw.js。接口见 ../q-shell/API.md
const { pick, dead } = require('../q-kit/pick.js');
const { point, edge } = require('../q-kit/touch.js');
const { hold } = require('../../core/fonts.js');
const { save } = require('../q-kit/shot.js');
const { toList } = require('../q-shell/contract.js');
const { Scene } = require('./engine/scene.js');

const keyOf = (d) => `${d.q}|${d.multi ? 1 : ''}|${toList(d.options).map((x) => x.id).join()}`;
const css = (w) => `left:${w.x.toFixed(1)}px;top:${w.y.toFixed(1)}px;font-size:${w.z.toFixed(1)}px;line-height:${w.lh.toFixed(1)}px;color:${w.col}${w.sw ? `;-webkit-text-stroke:${w.sw.toFixed(1)}px ${w.col}` : ''}`;

Component({
  properties: {
    keep: { type: Object, value: null },   // 上次没做完做到哪，save() 给的那份
    show: { type: Boolean, value: false },
    look: { type: String, value: 'stardust' },
    pal: { type: String, value: 'default' },
    dice: { type: Boolean, value: true },   // 这一局开没开掷骰，末世的主色跟着变
    pet: { type: String, value: 'peng' },
    reduced: { type: Boolean, value: false },
    data: { type: null, value: null },
    phase: { type: String, value: 'play' },
    receipt: { type: null, value: null },
    area: { type: null, value: null },
  },
  data: { alive: false, still: false, lines: [], keys: [], bg: '', ff: '', fw: 600 },
  observers: { 'show, look, pal, dice, reduced, data, area, phase, receipt': function sync() { this.sync(); } },
  lifetimes: {
    attached() { this.ready = true; this.sync(); },
    detached() { this.ready = false; this.drop(); },
  },
  pageLifetimes: { hide() { this.onCancel(); } },
  methods: edge({
    sync() {
      const { show, look, pal, dice, reduced, data, area, phase, receipt } = this.properties;
      if (!this.ready) return;
      if (!show) this.want = false;
      if (!show || !data || !area || !area.w) { this.drop(); return; }
      const id = [keyOf(data), look, pal, dice, reduced, area.w, area.h, area.top, hold(keyOf(data), look, () => this.sync())].join('|');
      if (id !== this.key) { this.drop(); this.key = id; this.setData({ alive: true }, () => this.open(id)); return; }
      if (!this.scene) return;
      this.scene.update({ hints: toList(data.hints) });
      this.scene.receipt(receipt, phase);
    },
    open(id) {
      pick(this, '.qd__cv').then((c) => {
        if (!c || this.key !== id || this.scene) return;
        const { look, pal, dice, reduced, data, area, phase, receipt } = this.properties;
        this.scene = Scene({
          canvas: c.canvas, area, look, pal, dice, reduced, receipt, keep: this.properties.keep, data: Object.assign({}, data, { options: toList(data.options), hints: toList(data.hints) }), on: (n, x, then) => this.on(n, x, then),
        });
        this.setData({ ff: this.scene.S.ff, fw: this.scene.S.w });
        this.scene.receipt(receipt, phase);
        if (this.want) { this.want = false; this.scene.demo(); }
        this.createSelectorQuery().select('.qd').boundingClientRect((r) => { this.box = r; }).exec();
      }).catch(() => dead(this));
    },
    drop() {
      if (this.scene) this.scene.free();
      this.scene = null;
      if (this.key) { this.key = ''; if (this.ready) this.setData({ alive: false, still: false, lines: [], keys: [], bg: '' }); }
    },
    on(name, x, then) {
      if (name === 'answer') this.triggerEvent('answer', { answer: x });
      else if (name === 'feel') this.triggerEvent('feel', { name: x });
      else if (name === 'busy') this.triggerEvent('busy', { on: x });
      else if (name === 'ready') this.triggerEvent('ready', { on: !!x, label: x });
      else if (name === 'tone') { this.setData({ bg: x.bg }); this.triggerEvent('tone', x); } else if (name === 'keys') this.setData({ keys: x });
      else if (name === 'words') { if (x) this.setData({ still: true, lines: x.map((w, k) => ({ k, t: w.t, css: css(w) })) }, then); else this.setData({ still: false }, then); }
      else if (name === 'settle') { if (x.at) this.shoot(x); else this.triggerEvent('settle', x); }
    },
    // 成品图按 3 倍另画一张，字才清楚
    shoot(x) {
      const scene = this.scene;
      setTimeout(() => {
        if (!scene || this.scene !== scene) return;
        const off = scene.still();
        (off ? save(off) : Promise.resolve('')).then((image) => { if (this.scene === scene) this.triggerEvent('settle', Object.assign({}, x, { image })); });
      }, 0);
    },

    save() { const o = this.scene && this.scene.g.o; return o ? { bad: o.filter((q) => q.dead).map((q) => q.id), on: o.filter((q) => q.on).map((q) => q.id) } : null; },
    at(t) { return point({ touches: [t] }, this.box || { left: 0, top: 0 }); },
    find(e) { return toList(e.changedTouches).find((t) => t.identifier === this.finger); },
    onDown(e) {
      const t = e.changedTouches[0];
      if (!this.scene || (this.finger != null && e.touches && e.touches.length > 1)) return false;
      if (this.finger != null) this.onCancel();   // 上一下没收到松手
      this.scene.g.show = null;
      const took = !!this.scene.down(this.at(t));
      if (took) this.finger = t.identifier;
      return took;
    },
    onMove(e) { const t = this.scene && this.find(e); if (t) this.scene.move(this.at(t)); },
    onUp(e) { if (this.scene && this.find(e)) { this.finger = null; this.scene.up(); } },
    onCancel() { this.finger = null; if (this.scene) this.scene.cancel(); },
    onTap(e) { if (this.scene) this.scene.choose(Number(e.currentTarget.dataset.i)); },

    // 外壳刚进来就叫，画布可能还没好：记着，好了马上演
    demo() { if (this.scene) return this.scene.demo(); this.want = true; return true; },
    skip() { if (this.scene) this.scene.skip(); },
    submit() { if (this.scene && (this.properties.phase === 'play' || this.properties.phase === 'off')) this.scene.submit(); },
  }, ['onDown', 'onMove', 'onUp', 'onCancel'], ['onTap']),
});
