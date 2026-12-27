// 分类：一笔从上划到下，再用手把它分成两半。只做接线，手在 model.js，画在 draw.js。
// 给外壳：keep() → 箱名那条的上沿（页面像素，没开着回 null）。提示、反馈的底板最低只能到这里，箱名要一直看得到。
const { pick, dead } = require('../q-kit/pick.js');
const { point, edge } = require('../q-kit/touch.js');
const { hold } = require('../../core/fonts.js');
const { toList } = require('../q-shell/contract.js');
const { createEngine, boxOf } = require('./engine.js');

const norm = (d) => (d ? Object.assign({}, d, { bins: toList(d.bins), items: toList(d.items), done: d.done || {} }) : null);
const keyOf = (d) => (d ? JSON.stringify([d.q, d.step, d.bins, d.items]) : '');
const fix = (r) => (r ? Object.assign({}, r, { wrong: r.wrong ? toList(r.wrong) : null }) : null);

// 钉在上沿的箱名：每个带自己的序号，两个箱同名也认得清
const named = (p) => p && { left: p.left.map((t, k) => ({ k, t })), right: p.right.map((t, k) => ({ k, t })) };

Component({
  properties: {
    show: { type: Boolean, value: false },
    look: { type: String, value: 'stardust' },
    pal: { type: String, value: 'default' },
    dice: { type: Boolean, value: true },   // 这一局开没开掷骰，颜色跟着变
    reduced: { type: Boolean, value: false },
    data: { type: null, value: null },
    phase: { type: String, value: 'play' },
    receipt: { type: null, value: null },
    area: { type: null, value: null },
    keep: { type: Object, value: null },   // 上次没做完做到哪，save() 给的那份
  },
  data: { box: null, flat: false, hits: [], pins: null, ink: '', live: '' },
  observers: {
    'show, data, area': function () { this._sync(); },
    'look, pal, dice': function () { if (this._e) this._e.skin(this.properties.look, this.properties.pal, this.properties.dice); },
    reduced(on) { if (this._e) this._e.model.still(on); },
    receipt(r) { if (this._e) this._e.model.receive(fix(r), (norm(this.properties.data) || {}).done); },
    phase(p) { if (this._e && p === 'judging') this._e.model.waiting(); },
  },
  lifetimes: {
    attached() { this._in = true; this._sync(); },
    detached() { this._in = false; this._free(); },
  },
  pageLifetimes: { hide() { this.onCancel(); } },
  methods: edge({
    _sync() {
      if (!this._in) return;
      const p = this.properties;
      const d = norm(p.data);
      if (!p.show || !d || !p.area || d.bins.length < 2 || !d.items.length) {
        if (!p.show) this._free();
        return;
      }
      const a = p.area;
      const key = keyOf(d) + [a.w, a.h, a.top, a.bottom, hold(keyOf(d), p.look, () => this._sync())].join();
      if (key === this._key) return;
      const ask = keyOf(d);
      this._kept = ask === this._ask ? (this._e ? this._e.model.kept() : this._kept) : this._ask == null ? this.data.keep : null;   // 转屏：划到哪还在哪
      this._ask = ask;
      this._free();
      this._key = key;
      this.setData({ box: boxOf(a), hits: [], pins: null, live: '' }, () => this._open(key, d).catch(() => dead(this)));
    },
    async _open(key, d) {
      const c = await pick(this, '.qso__can');
      if (!this._in || key !== this._key || !c) return;
      const p = this.properties;
      this._data = d;
      this._e = createEngine({
        canvas: c.canvas, area: p.area, look: p.look, pal: p.pal, dice: p.dice, reduced: p.reduced, data: d, receipt: fix(p.receipt), flat: this.data.flat, kept: this._kept,
        on: {
          answer: (answer) => this.triggerEvent('answer', { answer }),
          step: (s) => this.triggerEvent('step', s),
          feel: (name) => this.triggerEvent('feel', name === 'wrong' ? { name, box: this._box() } : { name }),   // 宠物跟着「错」来，站哪这时就得知道，不等演完
          settle: (s) => this._settle(s),
          rows: (i) => this._rows(i),
        },
      });
      if (!this._e) {                                             // 没有 webgl：换一块二维画布
        if (this.data.flat) dead(this);                           // 二维也拿不到：交回现有画面
        else this.setData({ flat: true }, () => this._open(key, d).catch(() => dead(this)));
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
      if (this._e) this._e.free(!this._in);
      this._e = null;
    },
    // 每条的透明按钮跟着纸走；i 是刚改的那一条，念一句
    _rows(i) {
      if (!this._e) return;
      const { model } = this._e;
      const top = this.data.box.y;
      const list = model.hits();
      if (this.data.data.modern) this.triggerEvent('step', { ready: model.G.full && !model.G.asked });
      const pins = named(model.pins());
      const { cp, ck, pin } = this._e.view.tones;
      const [bg, ink] = pin || [cp, ck];
      const d = this.data;
      this.setData({
        hits: list.map((h) => Object.assign({}, h, { top: h.top - top })), pins,
        ink: pins ? `background:${bg};color:${ink}` : d.ink,
        live: i != null && list[i + 1] ? list[i + 1].label : d.live,
      });
    },
    _box() { return { bottom: this._e ? this._e.model.G.L.bot : 0 }; },   // 宠物站位要知道纸的下沿
    _settle({ seq, final, at, image }) {
      const box = this._box();
      if (!final) {
        this.triggerEvent('settle', { seq, box });
        return;
      }
      this.setData({ live: '全部分对了' });   // 读屏：和别的题一样，对了说一句
      const e = this._e;
      image.then((src) => { if (this._in && e === this._e) this.triggerEvent('settle', { seq, image: src, at, box }); });
    },

    /* ---------- 手 ---------- */
    submit() { if (this._e) this._e.model.tap(-1); },
    onDown(e) {
      if (!this._e) return false;
      const two = this._held && e.touches && e.touches.length > 1;
      this._lift();                                               // 按着的那一条被换掉时收不到松手，从这一下重新算
      if (two) return false;                                       // 真有第二根手指，先放手
      const t = e.changedTouches[0];
      this._held = true;
      this._id = t.identifier;
      this._where();
      const took = !!this._e.model.down(this._at(t));
      if (took) this.triggerEvent('busy', { on: true });
      return took;
    },
    onMove(e) {
      const t = this._find(e.touches);
      if (t && this._e) this._e.model.move(this._at(t));
    },
    onUp(e) { if (this._find(e.changedTouches)) this._lift(); },
    onCancel() { this._lift(true); },
    onTap(e) {
      if (this.data.data.modern && e.currentTarget.dataset.i < 0) return;
      this._lift();                                               // 读屏代点时不一定有松手
      if (this._e && !(Date.now() - (this._flipped || 0) < 500)) this._e.model.tap(Number(e.currentTarget.dataset.i));   // 刚由那一下手指换过边的，不再换回去
    },
    _find(list) { return toList(list).find((t) => t.identifier === this._id); },
    _at(t) { return point(t, this._rect || { left: 0, top: 0 }); },
    _lift(cut) {
      if (!this._held) return;
      this._held = false;
      if (this._e && this._e.model.up(cut)) this._flipped = Date.now();
      this.triggerEvent('busy', { on: false });
    },

    /* ---------- 外壳调 ---------- */
    keep() { return this._e ? this._e.model.keep() : null; },
    save() { return this._e ? this._e.model.leave() : null; },
    demo() { if (this._e) this._e.model.demo(); },
    skip() { if (this._e) this._e.model.finish(); },
  }, ['onDown', 'onMove', 'onUp', 'onCancel'], ['onTap']),
});
