'use strict';
// 证据表。只做接线：排版在 engine/layout.js，手和状态在 engine/model.js，画在 engine/draw.js。接口见 ../q-shell/API.md
const base = require('../../core/base-behavior.js');
const { pick, dead } = require('../q-kit/pick.js');
const { canvasClock } = require('../../core/clock.js');
const { Clock } = require('../q-kit/clock.js');
const { stage } = require('../q-kit/stage.js');
const pen = require('../q-kit/pen.js');
const { shot } = require('../q-kit/shot.js');
const { edge } = require('../q-kit/touch.js');
const { hold } = require('../../core/fonts.js');
const { layout, FOOT } = require('./engine/layout.js');
const { createModel } = require('./engine/model.js');
const { createDraw, palette, fontOf } = require('./engine/draw.js');

const ROOM = 20;   // 画布上下多出一点，放影子

Component(require('../q-kit/frame.js')({
  behaviors: [base],
  properties: {
    dice: { type: Boolean, value: true },
  },
  data: { cv: '', rows: [], rules: [], all: '', ink: '', live: '' },
  observers: {
    'show, look, pal, dice, reduced, area, data.**': function () { this.open(); },
    frame(f) {
      if (!f) { this.setData({ frameHead: [], frameRows: [] }); return; }
      this.setData({
        frameHead: (f.columns || []).map((t, k) => ({ k, t })),
        frameRows: (f.rows || []).map((r) => Object.assign({}, r, { cellRows: (r.cells || []).map((t, c) => ({ c, t })) })),
      });
    },
    receipt(r) { this.hear(r); },
  },
  lifetimes: {
    created() { this.bad = []; },
    attached() { this.on = true; this.open(); },
    detached() { this.on = false; this.close(); },
  },
  pageLifetimes: {
    hide() { if (this.m) { this.m.cancel(); this.busy(false); } },
    show() { this.kick(); },
  },
  methods: edge({
    open() {
      const { show, area: a, look, pal, dice, reduced, data: q } = this.data;
      if (!this.on) return;
      if (!show || !q || !q.columns || !a || !a.w) { this.close(); return; }
      const ask = JSON.stringify([q.q, q.columns, q.rows, q.rules, q.memo]);
      const key = [ask, look, pal, dice, reduced, a.w, a.h, a.top, a.bottom, hold(ask, look, () => this.open())].join('|');
      if (key === this.key) return;
      if (ask !== this.ask) { const k = (this.ask == null && this.data.keep) || {}; this.bad = (k.bad || []).slice(); this.sel = k.sel || null; this.rule = k.rule || 0; this.ask = ask; }   // 换了题；只是转屏、换配色，选着的、错过的还在
      this.close();
      this.key = key;
      const y0 = Math.max(0, a.top - ROOM);
      const H = Math.min(a.h, a.bottom + ROOM) - y0;
      this.setData({ cv: `top:${y0}px;height:${H}px`, ink: `font-family:${palette(look, pal, dice).face};color:${palette(look, pal, dice).ink}`, rows: [], live: '' }, () => {
        if (this.key !== key) return;
        pick(this, '.qt__cv').then((r) => { if (r && this.on && this.key === key) this.start(r.canvas, y0, H); }).catch(() => dead(this));
      });
    },
    start(canvas, y0, H) {
      const { area: a, look, pal, dice, reduced, data: q } = this.data;
      const st = stage(canvas, { w: a.w, h: H, dpr: a.dpr || 2 });
      const font = fontOf(palette(look, pal, dice));
      const tool = (st.make2d(1, 1) || st).ctx;
      const L = layout({ columns: q.columns, rows: q.rows, rules: q.rules, dice, W: a.w, top: a.top, bottom: a.bottom, measure: (t, z, b) => pen.width(tool, t, font(z, b)) });
      this.st = st;
      this.y0 = y0;
      this.L = L;
      this.pen = createDraw({ ctx: st.ctx, make2d: st.make2d, dpr: st.dpr, look, pal, dice, W: a.w, y0, H });
      this.tick = canvasClock(canvas);
      this.clk = Clock({ clock: this.tick, reduced });
      this.m = createModel({
        L, memo: q.memo, reduced,
        answer: (i) => { this.busy(false); this.say('在等结果'); this.triggerEvent('answer', { answer: { index: i } }); },
        settle: (d) => this.settled(d),
        ready: (label) => this.triggerEvent('ready', { on: !!label, label }),
        feel: (name) => this.fireFeel(name),
        changed: () => { const s = this.m.g.sel; this.sel = s < 0 ? null : q.rows[s].id; this.rows(); },
      });
      const r = this.data.receipt || {};
      this.seen = { seq: Number(r.seq) || 0, fail: Number(r.fail) || 0 };
      if (!r.all && r.pick && this.seen.seq && this.bad.indexOf(r.pick) < 0) { this.bad.push(r.pick); this.rule = r.rule || 0; }
      this.m.restore(r.all ? { right: r.pick || r.answer } : { wrong: this.bad, rule: this.rule, sel: this.sel });
      this.rows();
      this.kick();
    },
    close() {
      this.key = '';
      if (this.clk) { this.clk.stop(); this.tick.free(); }
      if (this.pen) this.pen.free();
      if (this.st) this.st.free();
      this.clk = null; this.tick = null; this.pen = null; this.st = null; this.m = null;
      this.busy(false);
    },
    // 给读屏的透明按钮：每行一个「选」、一个「划掉」
    rows() {
      const { m, L } = this;
      if (!m) return;
      const q = this.data.data;
      const { g } = m;
      const live = g.ph === 'play';
      const see = (r) => { const y = Math.max(L.body, L.body + r.y - g.y); return { y, h: Math.min(L.body + L.view, L.body + r.y - g.y + r.h) - y }; };
      this.rolled = g.y;
      this.setData({
        rows: L.rows.map((r, i) => {
          const s = g.rows[i];
          const b = see(r);
          const line = q.columns.map((c, k) => `${c}：${q.rows[i].cells[k] || '空'}`).join('，');
          return { id: r.id, box: `top:${b.y}px;height:${Math.max(0, b.h)}px;left:${L.x}px;width:${L.w}px`, off: b.h < 8, name: `${line}${s.bad ? '，不是这一行' : g.sel === i ? '，已选' : s.struck ? '，已划掉' : ''}`, cut: s.struck ? '恢复这一行' : '划掉这一行' };
        }),
        rules: q.rules.map((r, i) => ({ i, box: L.chip ? `top:${L.top - 6}px;height:44px;left:${L.rules[i].x}px;width:${L.rules[i].w}px` : `top:${m.rule(i)}px;height:${L.rlh}px;left:${L.x}px;width:${L.w}px`, name: `规则 ${r.k}：${r.t}${g.hot === i + 1 ? '，没对上' : ''}` })),
        all: live && g.rows.some((r) => r.struck) ? `top:${L.body + L.view + 6 + (FOOT - 44) / 2 + 2}px` : '',
      });
    },
    kick() {
      if (!this.clk || !this.m) return;
      if (!this.loop) this.loop = (dt, now) => {
        if (!this.m) return false;
        const on = this.m.step(dt, now);
        if (this.m) this.pen.paint(this.m);
        if (!on && this.m && this.rolled !== this.m.g.y) this.rows();
        return on;
      };
      this.clk.kick(this.loop);
    },
    hear(r) {
      if (!this.m || !r) return;
      const was = this.seen;
      this.seen = { seq: Number(r.seq) || 0, fail: Number(r.fail) || 0 };
      if (r.all) this.m.receive({ kind: 'win', pick: r.pick });
      else if (this.seen.seq > was.seq) {
        this.rule = r.rule || 0;
        if (r.pick && this.bad.indexOf(r.pick) < 0) this.bad.push(r.pick);
        this.m.receive({ kind: 'wrong', pick: r.pick, rule: this.rule, over: r.over, answer: r.answer });
      } else if (this.seen.fail > was.fail) { this.m.receive({ kind: 'back' }); this.say(''); }
      this.kick();
    },
    settled(d) {
      const { seq } = this.seen;
      const { m, st } = this;
      this.rows();
      if (!d.ok) { this.say(''); this.triggerEvent('settle', { seq }); return; }
      this.say('选对了');
      if (m.g.sel < 0) { this.triggerEvent('settle', { seq, image: '', at: null }); return; }
      this.pen.paint(m, true);
      const at = this.pen.box(m);
      shot(st, { x: at.x, y: at.y - this.y0, w: at.w, h: at.h }).then((image) => { if (this.m === m) this.triggerEvent('settle', { seq, image, at }); });
    },
    demo() { if (this.m) { this.m.demo(); this.kick(); } },
    nudge() { if (this.can() && this.m) { const fn = this.m.nudge || this.m.demo; if (fn) { const r = fn.call(this.m); this.kick(); return r !== false; } } return false; },
    skip() { if (this.m) { this.hear(this.data.receipt); this.m.skip(); this.kick(); } },
    submit() { if (this.can()) { this.m.submit(); this.kick(); } },
    save() { return { bad: this.bad, sel: this.sel, rule: this.rule }; },
    say(live) { if (this.on) this.setData({ live }); },
    busy(on) { if (this.held !== on) { this.held = on; if (this.on) this.triggerEvent('busy', { on }); } },

    can() { return this.m && (this.data.phase === 'play' || this.data.phase === 'off'); },
    onDown(e) { const t = e.changedTouches[0]; const took = this.can() && !!this.m.down(t.identifier, t.clientX, t.clientY); if (took) this.busy(true); this.kick(); return took; },
    onMove(e) { if (this.m) { e.changedTouches.forEach((t) => this.m.move(t.identifier, t.clientX, t.clientY)); this.kick(); } },
    onUp(e) { if (this.m) { e.changedTouches.forEach((t) => this.m.up(t.identifier)); if (!e.touches.length) this.busy(false); this.kick(); } },
    onCancel() { if (this.m) { this.m.cancel(); this.busy(false); this.kick(); } },
    onPick(e) { if (this.can()) { this.m.choose(Number(e.currentTarget.dataset.i)); this.kick(); } },
    onCut(e) { if (this.can()) { this.m.strike(Number(e.currentTarget.dataset.i)); this.kick(); } },
    onRule(e) { if (this.can()) { this.m.toggle(Number(e.currentTarget.dataset.i)); this.kick(); } },
    onAll() { if (this.can()) { this.m.restoreAll(); this.kick(); } },
  }, ['onDown', 'onMove', 'onUp', 'onCancel']),
}));
