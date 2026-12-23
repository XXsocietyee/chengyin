// 排序。接线：属性、触摸、读屏、成品图。画和逻辑在 draw.js、model.js。接口见 ../q-shell/API.md
const { toList } = require('../q-shell/contract.js');
const { pick, dead } = require('../q-kit/pick.js');
const { point } = require('../q-kit/touch.js');
const { shot } = require('../q-kit/shot.js');
const { sized } = require('../../../../utils/image-url.js');
// 和 playkit/utils/kit-img.js 的 fit(url, 'thumb') 一样；那个文件在另一个分包里，这里不能直接取
const fit = (url) => { try { return sized(url, 'thumb', { dpr: 2, webp: true }) || url; } catch (_) { return url; } };
const { createOrder, box } = require('./draw.js');

Component({
  properties: {
    show: { type: Boolean, value: false },
    look: { type: String, value: 'stardust' },
    pal: { type: String, value: 'default' },
    pet: { type: String, value: 'peng' },
    reduced: { type: Boolean, value: false },
    data: { type: null, value: null },
    phase: { type: String, value: 'play' },
    receipt: { type: null, value: null },
    area: { type: null, value: null },
  },
  data: { zone: null, keys: [], toolKey: null, over: false, live: '' },
  observers: {
    'show, look, pal, reduced, data, area': function () { this.build().catch(() => dead(this)); },
    'phase, receipt, data': function () { this.follow(); },
  },
  lifetimes: {
    attached() {
      this.seen = { seq: 0, fail: 0 };
      this.on = true;
      this.build().catch(() => dead(this));
    },
    detached() {
      this.on = false;
      this.drop();
    },
  },
  pageLifetimes: {
    hide() { this.onUp(); },
    show() { if (this.game) this.game.kick(); },
  },
  methods: {
    drop() {
      if (this.game) this.game.free();
      this.game = null;
    },
    question() {
      const d = this.data.data;
      const a = this.data.area;
      const items = toList(d && d.items).map((x) => ({ id: String(x.id), label: String(x.label || ''), img: String(x.img || '') }));
      return items.length > 1 && a && a.w && a.bottom > a.top ? Object.assign({}, d, { items }) : null;
    },
    // 题、主题、大小变了才重来；同一道题只是多了结果，不动
    async build() {
      if (!this.on) return;
      const { show, look, pal, reduced, area } = this.data;
      const data = show ? this.question() : null;
      const list = data && JSON.stringify(data.items.map((x) => [x.id, x.label, !!x.img])); // 图的地址会重新签名，不算换题
      const key = data ? JSON.stringify([look, pal, reduced, area, list]) : '';
      if (key === this.key) return;
      const kept = this.game && list === this.items ? this.game.model.order() : null; // 转屏、换肤：排到哪还在哪
      this.key = key;
      this.items = list;
      this.drop();
      if (!data) {
        this.setData({ zone: null, keys: [], toolKey: null, live: '' });
        return;
      }
      const r = this.data.receipt || {};
      this.seen = { seq: Number(r.seq) || 0, fail: Number(r.fail) || 0 };
      const done = toList(data.done && data.done.order).map(String);
      const solved = done.length === data.items.length || !!r.all || this.data.phase === 'right';
      await new Promise((ok) => this.setData({ zone: box(area), over: solved, live: '' }, ok));
      const cv = this.on && this.key === key ? await pick(this, '#order') : null;
      if (!this.on || this.key !== key) return;
      if (!cv) {
        this.key = '';
        return;
      }
      this.game = createOrder({
        canvas: cv.canvas, look, pal, reduced, area, data, solved, busyMs: Date.now, fit,
        order: done.length ? done : kept || toList(data.lastOrder).map(String),
        on: (name, detail) => this.hear(name, detail),
      });
      this.names();
      this.place();
      this.follow();
    },
    place() {
      this.createSelectorQuery().select('.q-order').boundingClientRect((b) => { if (b) this.rect = b; }).exec();
    },
    // 每个位置一个透明的按钮，读屏点着也能排完
    names() {
      if (!this.game) return;
      const { model, layout } = this.game;
      const { g } = model;
      const text = (s) => this.game.labels[s.i];
      const keys = g.s.slice().sort((a, b) => a.slot - b.slot).map((s) => ({
        slot: s.slot,
        y: layout.top + s.slot * layout.h,
        h: layout.h,
        label: g.sel && g.sel !== s ? `放到第 ${s.slot + 1} 条，现在是：${text(s)}` : `第 ${s.slot + 1} 条：${text(s)}${g.sel === s ? '，已拿起' : ''}`,
      }));
      this.setData({ keys, toolKey: { x: 16 + layout.cx - 40, y: layout.top - 34, h: 56 } });
    },
    hear(name, detail) {
      if (!this.on) return;
      if (name === 'live') {
        if (!this.game) return;
        const t = (i) => this.game.labels[i];
        const say = detail.pick != null ? `拿起：${t(detail.pick)}` : detail.i != null ? `${t(detail.i)}，放到第 ${detail.slot + 1} 条` : '';
        this.names();
        this.setData({ live: say });
      } else if (name === 'settle' && detail.ok) this.finish(detail.seq);
      else if (name === 'settle') this.triggerEvent('settle', { seq: detail.seq, box: this.where() });
      else if (name === 'answer') this.triggerEvent('answer', { answer: detail });
      else this.triggerEvent(name, name === 'feel' ? { name: detail } : name === 'busy' ? { on: detail } : detail);
    },
    where() {
      const { layout, model } = this.game;
      return { top: layout.top, h: layout.h, n: layout.n, sag: model.g.sag };
    },
    finish(seq) {
      const { game } = this;
      this.setData({ over: true, live: game.word ? `拼出来的是：${game.word}` : '接上了' });
      shot(game.stage, game.cut).then((image) => {
        if (this.on && this.game === game) this.triggerEvent('settle', { seq, image, at: game.at, box: this.where() });
      });
    },
    follow() {
      const { game } = this;
      if (!game) return;
      const { phase, data } = this.data;
      const r = this.data.receipt || {};
      const seq = Number(r.seq) || 0;
      const fail = Number(r.fail) || 0;
      const { sent, res } = game.model.g;
      game.model.phase(phase);
      if (fail > this.seen.fail) game.model.fail();
      else if (sent && !res && (seq > this.seen.seq || r.all)) game.receipt({ ok: !!(r.all || r.ok), wrong: toList(r.wrong), seq });
      this.seen = { seq, fail };
      if (r.all || (r.ok && data)) game.setWord(data.word);
      else if (data) game.setPeek(data.peek);
      game.kick();
    },
    onDown(e) {
      if (!this.game || !this.rect) return;
      if (e.touches.length > 1) {
        this.onUp();
        return;
      }
      if (this.game.model.down(point(e, this.rect))) this.game.kick();
    },
    onDrag(e) {
      if (!this.game || !this.rect) return;
      this.game.model.drag(point(e, this.rect));
    },
    onUp() {
      if (!this.game) return;
      this.game.model.up();
      this.game.kick();
      this.place();
    },
    onKey(e) {
      if (!this.game) return;
      this.game.model.tap(Number(e.currentTarget.dataset.slot));
      this.names();
      this.game.kick();
    },
    onRun() {
      if (!this.game) return;
      this.game.model.run();
      this.game.kick();
    },
    demo() {
      if (this.game && this.game.model.demo()) this.game.kick();
    },
    skip() {
      if (this.game) this.game.skip();
    },
  },
});
