// 分类：一笔从上划到下，再用手把它分成两半。只做接线，手在 model.js，画在 draw.js。
const { pickCanvas } = require('../../core/canvas.js');
const { point } = require('../q-kit/touch.js');
const { toList } = require('../q-shell/contract.js');
const { createEngine, boxOf } = require('./engine.js');
const pet = require('./pet.js');

const norm = (d) => (d ? Object.assign({}, d, { bins: toList(d.bins), items: toList(d.items), done: d.done || {} }) : null);
const keyOf = (d) => (d ? JSON.stringify([d.q, d.step, d.bins, d.items]) : '');
const fix = (r) => (r ? Object.assign({}, r, { wrong: r.wrong ? toList(r.wrong) : null }) : null);

Component({
  properties: {
    show: { type: Boolean, value: false },
    look: { type: String, value: 'stardust' },
    pal: { type: String, value: 'default' },
    reduced: { type: Boolean, value: false },
    data: { type: null, value: null },
    phase: { type: String, value: 'play' },
    receipt: { type: null, value: null },
    area: { type: null, value: null },
  },
  data: { box: null, flat: false, hits: [], pins: null, ink: '', live: '' },
  observers: {
    'show, data, area': function () { this._sync(); },
    'look, pal': function () { if (this._e) this._e.skin(this.properties.look, this.properties.pal); },
    reduced(on) { if (this._e) this._e.model.still(on); },
    receipt(r) { if (this._e) this._e.model.receive(fix(r)); },
    phase(p) { if (this._e && p === 'judging') this._e.model.waiting(); },
  },
  lifetimes: {
    attached() { this._in = true; this._sync(); },
    detached() { this._in = false; this._free(); },
  },
  pageLifetimes: { hide() { this._lift(); } },
  methods: {
    _sync() {
      if (!this._in) return;
      const p = this.properties;
      const d = norm(p.data);
      if (!p.show || !d || !p.area || d.bins.length < 2 || !d.items.length) {
        if (!p.show) this._free();
        return;
      }
      const a = p.area;
      const key = keyOf(d) + [a.w, a.h, a.top, a.bottom].join();
      if (key === this._key) return;
      this._free();
      this._key = key;
      this.setData({ box: boxOf(a), hits: [], pins: null, live: '' }, () => this._open(key, d));
    },
    async _open(key, d) {
      const c = await pickCanvas(this, '.qso__can');
      if (!this._in || key !== this._key || !c) return;
      const p = this.properties;
      this._data = d;
      this._e = createEngine({
        canvas: c.canvas, area: p.area, look: p.look, pal: p.pal, reduced: p.reduced, data: d, receipt: fix(p.receipt), flat: this.data.flat,
        on: {
          answer: (answer) => this.triggerEvent('answer', { answer }),
          step: (s) => this.triggerEvent('step', s),
          feel: (name) => this.triggerEvent('feel', { name }),
          settle: (s) => this._settle(s),
          rows: (i) => this._rows(i),
        },
      });
      if (!this._e) {                                             // 没有 webgl：换一块二维画布
        if (!this.data.flat) this.setData({ flat: true }, () => this._open(key, d));
        return;
      }
      this._where();
      this._rows();
    },
    // 组件在屏幕上的位置，手指坐标要减掉它
    _where() { this.createSelectorQuery().select('.qso').boundingClientRect((r) => { if (r) this._rect = { left: r.left, top: r.top }; }).exec(); },
    _free() {
      this._lift();
      this._key = '';
      if (this._e) this._e.free();
      this._e = null;
    },
    // 每条的透明按钮跟着纸走；i 是刚改的那一条，念一句
    _rows(i) {
      if (!this._e) return;
      const { model } = this._e;
      const top = this.data.box.y;
      const list = model.hits();
      if (model.G.L) pet.sheet(model.G.L.bot);
      const n = { hits: list.map((h) => Object.assign({}, h, { top: h.top - top })), pins: model.pins() };
      const { cp, ck, pin } = this._e.view.tones;
      const [bg, ink] = pin || [cp, ck];
      if (n.pins) n.ink = `background:${bg};color:${ink}`;
      if (i != null && list[i + 1]) n.live = list[i + 1].label;
      this.setData(n);
    },
    _settle({ seq, final, crop }) {
      if (!final) {
        this.triggerEvent('settle', { seq });
        return;
      }
      const send = (image) => { if (this._in) this.triggerEvent('settle', { seq, image, at: crop.at }); };
      if (!this._e) return;
      const { px, at } = crop;
      wx.canvasToTempFilePath({
        canvas: this._e.canvas, x: px.x, y: px.y, width: px.w, height: px.h, destWidth: Math.round(at.w * 2), destHeight: Math.round(at.h * 2), fileType: 'png',
        success: (r) => send(r.tempFilePath), fail: () => send(''),
      }, this);
    },

    /* ---------- 手 ---------- */
    onDown(e) {
      if (!this._e) return;
      if (this._id != null) { this._lift(); return; }             // 第二根手指按下来，先放手
      const t = e.changedTouches[0];
      this._id = t.identifier;
      this._where();
      if (this._e.model.down(this._at(t))) this.triggerEvent('busy', { on: true });
    },
    onMove(e) {
      const t = this._find(e.touches);
      if (t && this._e) this._e.model.move(this._at(t));
    },
    onUp(e) { if (this._find(e.changedTouches)) this._lift(); },
    onTap(e) { if (this._e) this._e.model.tap(Number(e.currentTarget.dataset.i)); },
    _find(list) { return toList(list).find((t) => t.identifier === this._id); },
    _at(t) { return point(t, this._rect || { left: 0, top: 0 }); },
    _lift() {
      if (this._id == null) return;
      this._id = null;
      if (this._e) this._e.model.up();
      this.triggerEvent('busy', { on: false });
    },

    /* ---------- 外壳调 ---------- */
    demo() { if (this._e) this._e.model.demo(); },
    skip() { if (this._e) this._e.model.finish(); },
  },
});
