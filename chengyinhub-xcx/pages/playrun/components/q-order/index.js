// 排序。接线：属性、触摸、读屏、成品图。画和逻辑在 draw.js、model.js。接口见 ../q-shell/API.md
// 比 API.md 多两样，外壳接：
//   属性 note：反馈、提示那块的底边，px，和 area.top 同一个原点（外壳把题往下推了 push，要先减掉）。没有就是 0。
//     给了工具就坐到它下面，收了自己回去。
//   settle 里的 least：答对时才带，成品图最小能缩到几成，再小条上的字就不到 9 px。外壳算出来的 k 比它小，
//     就按 least 缩，放不下的裁掉，别再往下缩。
const { toList } = require('../q-shell/contract.js');
const { pick, dead } = require('../q-kit/pick.js');
const { point, edge } = require('../q-kit/touch.js');
const { hold } = require('../../core/fonts.js');
const { shot } = require('../q-kit/shot.js');
const { createOrder, box } = require('./draw.js');

const least = (fs) => Math.min(1, Math.ceil((9 / fs) * 1000) / 1000);

Component(require('../q-kit/frame.js')({
  properties: {
    dice: { type: Boolean, value: true },
    note: { type: Number, value: 0 },
  },
  data: { zone: null, reader: false, keys: [], toolKey: null, over: false, live: '' },
  observers: {
    'show, look, pal, dice, reduced, data, area': function () { this.build().catch(() => dead(this)); },
    'phase, receipt, data': function () { this.follow(); },
    note(y) {
      if (!this.game) return;
      this.game.model.note(y);
      this.names();
      this.game.kick();
    },
  },
  lifetimes: {
    attached() {
      this.seen = { seq: 0, fail: 0 };
      this.on = true;
      if (wx.checkIsOpenAccessibility) wx.checkIsOpenAccessibility({ success: (r) => { if (this.on && r.open) this.setData({ reader: true }); } });
      this.build().catch(() => dead(this));
    },
    detached() {
      this.on = false;
      this.drop();
    },
  },
  pageLifetimes: {
    hide() { this.onCancel(); },
    show() { if (this.game) this.game.kick(); },
  },
  methods: edge({
    drop() {
      if (this.game) this.game.free();
      this.game = null;
    },
    question() {
      const d = this.data.data;
      const a = this.data.area;
      const items = toList(d && d.items).map((x) => ({ id: String(x.id), label: String(x.label || '') }));
      return items.length > 1 && a && a.w && a.bottom > a.top ? Object.assign({}, d, { items }) : null;
    },
    // 题、主题、大小变了才重来；同一道题只是多了结果，不动
    async build() {
      if (!this.on) return;
      const { show, look, pal, dice, reduced, area } = this.data;
      const data = show ? this.question() : null;
      const key = data ? JSON.stringify([look, pal, dice, reduced, area, data.items, data.hasWord, data.modern, hold(JSON.stringify(data.items), look, () => this.build().catch(() => dead(this)))]) : '';
      if (key === this.key) return;
      const kept = this.game && JSON.stringify(data && data.items) === this.items ? this.game.model.order() : !this.game && this.data.keep ? this.data.keep.order : null; // 转屏、换肤：排到哪还在哪
      this.key = key;
      this.items = JSON.stringify(data && data.items);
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
        canvas: cv.canvas, look, pal, dice, reduced, area, data, solved, busyMs: Date.now,
        order: done.length ? done : kept || toList(data.lastOrder).map(String),
        on: (name, detail) => this.hear(name, detail),
      });
      if (!solved && data.modern && kept && this.data.keep?.moved) {
        this.game.model.g.moved = true;
        this.triggerEvent('step', { ready: true });
      }
      this.game.model.note(this.data.note);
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
      this.setData({ keys, toolKey: { x: 16 + layout.cx - 40, y: model.seat() - (layout.bare ? 44 : 64), h: layout.bare ? 44 : 56 } });
    },
    save() { return this.game ? { order: this.game.model.order(), moved: this.game.model.g.moved } : null; },
    hear(name, detail) {
      if (!this.on) return;
      if (name === 'live') {
        if (!this.game) return;
        if (this.game.model.g.hold) { this.late = detail; return; }      // 手还拖着：读屏那几个按钮等放下再换
        const t = (i) => this.game.labels[i];
        const say = detail.pick != null ? `拿起：${t(detail.pick)}` : detail.i != null ? `${t(detail.i)}，放到第 ${detail.slot + 1} 条` : '';
        this.names();
        this.setData({ live: say });
      } else if (name === 'settle' && detail.ok) this.finish(detail.seq);
      else if (name === 'settle') this.triggerEvent('settle', { seq: detail.seq, box: this.where() });
      else if (name === 'answer') this.triggerEvent('answer', { answer: detail });
      else this.triggerEvent(name, name === 'feel' ? (detail === 'wrong' ? { name: detail, quiet: true } : { name: detail }) : name === 'busy' ? { on: detail } : detail);
    },
    told() { const d = this.late; this.late = null; if (d) this.hear('live', d); },
    where() {
      const { layout, model } = this.game;
      return { top: layout.top, h: layout.h, n: layout.n, sag: model.g.sag };
    },
    finish(seq) {
      const { game } = this;
      this.setData({ over: true, live: game.word ? `拼出来的是：${game.word}` : '接上了' });
      shot(game.stage, game.cut).then((image) => {
        if (this.on && this.game === game) this.triggerEvent('settle', { seq, image, at: game.at, least: least(game.layout.fs), box: this.where() });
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
      if (this.data.reader && this.data.data && this.data.data.modern) return false;
      if (!this.game || !this.rect || !this.game.model.down(point(e, this.rect))) return false;
      this.game.kick();
      return true;
    },
    onDrag(e) {
      if (!this.game || !this.rect) return;
      if (this.game.model.drag(point(e, this.rect))) this.game.kick();
    },
    onUp() {
      if (!this.game) return;
      const { model } = this.game;
      const dragged = model.g.modern && model.g.hold;
      model.up();
      if (dragged) this.triggerEvent('step', { ready: model.g.moved });
      this.told();
      this.game.kick();
      this.place();
    },
    // 第二根手指、来电、下拉：这一下不算，条回原来那一格
    onCancel() {
      if (!this.game) return;
      this.game.model.cancel();
      this.told();
      this.game.kick();
      this.place();
    },
    onKey(e) {
      // 读屏用两次点按代替拖动；普通拖动结束后补发的 tap 不再选一次。
      if (!this.game || (this.data.data.modern && !this.data.reader)) return;
      const { model } = this.game;
      model.tap(Number(e.currentTarget.dataset.slot));
      if (model.g.modern && !model.g.sel) this.triggerEvent('step', { ready: model.g.moved });
      this.names();
      this.game.kick();
    },
    onRun() { if (!this.data.data.modern) this.submit(); },
    submit() {
      if (!this.game) return;
      this.game.model.run();
      this.game.kick();
    },
    demo() {
      if (this.game && this.game.model.demo()) this.game.kick();
    },
    nudge() {
      if (this.game && this.game.model.nudge && this.game.model.nudge()) { this.game.kick(); return true; }
      return false;
    },
    skip() {
      if (this.game) this.game.skip();
    },
  }, ['onDown', 'onDrag', 'onUp', 'onCancel'], ['onKey', 'onRun']),
}, 'order', true));
