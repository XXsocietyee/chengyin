'use strict';
// 选择题 · 竹简卷轴。只做接线：手和状态在 engine/model.js，画在 engine/draw.js。接口见 ../q-shell/API.md
const base = require('../../core/base-behavior.js');
const { pickCanvas, freeCanvas, loseContext } = require('../../core/canvas.js');
const { canvasClock } = require('../../core/clock.js');
const { Clock } = require('../q-kit/clock.js');
const { stage } = require('../q-kit/stage.js');
const hand = require('../q-kit/pen.js');
const { shot } = require('../q-kit/shot.js');
const { edge } = require('../q-kit/touch.js');
const { hold } = require('../../core/fonts.js');
const { createModel } = require('./engine/model.js');
const { tail } = require('./engine/type.js');
const { createMulti } = require('./engine/multi.js');
const { createDraw, palette, fontOf } = require('./engine/draw.js');

const UP = 3;      // 照原型，纸从题面底边往下 44 放起，外壳给的是 47
const FOOT = 36;   // 照原型，离屏幕底边
const BELOW = (w) => (w < 390 ? 58 : 47);   // 外壳给的 top 离题面底边多远（q-shell/layout.js）
const ROOM = 26;   // 画布比能用的地方上下各多出这么多，放影子和光

Component(require('../q-kit/frame.js')({
  behaviors: [base],
  properties: {
    resident: Boolean,
    dice: { type: Boolean, value: true },
  },
  data: { gl: true, cv: '', rows: [], ink: '', live: '', word: '', plain: '' },
  observers: {
    'show, look, pal, dice, reduced, area, data.**': function () { this.open(); },
    receipt(r) { this.hear(r); },
  },
  lifetimes: {
    created() { this.bad = {}; },
    attached() { this.on = true; this.open(); },
    detached() { this.releaseForRestart(); },
  },
  pageLifetimes: {
    hide() { if (this.m) { this.m.cancel(); this.busy(false); } },
    show() { this.kick(); },
  },
  methods: edge({
    releaseForRestart() {
      this.on = false; this.close();
      if (this.surface) {
        loseContext(this.surface.gl);
        freeCanvas(this.surface.canvas);
        this.surface = null;
      }
    },
    open() {
      const { show, area: a, look, pal, dice, reduced, data: q } = this.data;
      if (!this.on) return;
      if (!show || !q || !a || !a.w) {
        if (!this.key) return;
        this.close();
        this.ask = this.wrote = this.wide = this._grip = null;
        this.took = false;
        this.setData({ rows: [], live: '', word: '' });
        return;
      }
      const ask = JSON.stringify([q.q, q.judge, q.multi, q.options]);
      const key = [ask, look, pal, dice, reduced, a.w, a.h, a.top, a.bottom, this.data.gl, hold(ask, look, () => this.open())].join('|');
      const hints = (q.hints || []).length;
      if (hints > (this.hints || 0) && this.data.word) this.setData({ word: '' });   // 提示由外壳写在同一行
      this.hints = hints;
      if (key === this.key) return;
      if (ask !== this.ask) { const k = (this.ask == null && this.data.keep) || {}; this.bad = Object.assign({}, k.bad); this.kept = k.on || null; this.ask = ask; }   // 换了题；只是转屏、换配色，坏过的还在
      this.close();
      const wrote = this.wrote === ask; this.wrote = ask;   // 同一题重新排字：竹简已经摊开了，不再卷一遍
      const turn = this.turn;
      this.key = key;
      this.flat = wrote;
      const c = palette(look, pal, dice);
      const top = Math.max(0, a.top - UP - ROOM);
      const H = Math.min(a.h, a.bottom + ROOM);
      this.setData({ cv: `top:${top}px;height:${H - top}px`, ink: `font-family:${c.face}${this.data.gl ? `;color:${c.reply}` : ''}`, plain: `top:${a.top - BELOW(a.w) + 10}px;height:${a.bottom - a.top + BELOW(a.w) - 10}px;--qc-side:${a.w < 350 ? 20 : 28}px`, rows: [], live: '', word: '' }, () => {
        if (!this.on || this.turn !== turn) return;
        if (!this.data.gl) { this.start(null, c, top, H); return; }
        if (this.surface) { this._canvasNode = this.surface.canvas; return this.start(this.surface.canvas, c, top, H); }
        pickCanvas(this, '.qc__cv').then((r) => {
          if (this.on && this.turn === turn) this.start(r && r.canvas, c, top, H);
        });
      });
    },
    start(canvas, c, top, H) {
      const { area: a, look, pal, dice, reduced, data: q } = this.data;
      const font = fontOf(c.face);
      let st = null;
      let draw = null;
      if (canvas) {
        st = stage(canvas, { w: a.w, h: H - top, dpr: Math.min(2, a.dpr || 2), type: 'webgl', shared: this.surface });
        if (this.data.resident && st.gl && !this.surface) this.surface = { canvas, gl: st.gl };
        try { if (st.gl) draw = createDraw({ gl: st.gl, make2d: st.make2d, look, pal, dice, W: a.w, top, H, k: st.dpr }); } catch (_) { draw = null; }
      }
      // 拿不到 webgl、着色器没编过：换成一列普通的句子，题照样能做完
      if (this.data.gl && !draw) { if (st) st.free(true); this.surface = null; this.setData({ gl: false }, () => this.open()); return; }
      const pen = draw ? st.make2d(1, 1).ctx : null;
      const measure = pen ? (t, z, big) => hand.width(pen, t, font(z, big)) : (t, z) => Array.from(t).length * z;
      this.wide = (t) => measure(t, 14.5, 0);
      this.st = st;
      this.top = top;
      this.pen = draw;
      this.tick = canvasClock(canvas);   // 没有画布时它自己退回定时器
      this.clk = Clock({ clock: this.tick, reduced });
      this.m = (q.multi ? createMulti : createModel)({
        multi: q.multi,
        options: q.options, judge: q.judge, mat: look, W: a.w, top: a.top - UP, bottom: Math.min(a.h - FOOT, a.bottom + 2), measure, reduced: reduced || !draw, quick: !draw, dice, free: () => this.can(), now: this.clk.now,
        answer: (i) => { this.busy(false); this.say('在等结果'); this.triggerEvent('answer', { answer: q.multi ? { indexes: i } : { index: i } }); },
        ready: (label) => this.triggerEvent('ready', { on: !!label, label }),
        changed: () => { this.kept = this.m.picks(); this.rows(); },
        settle: (d) => this.settled(d),
        feel: (name, pass) => (pass ? this.triggerEvent('feel', { name, pass }) : this.fireFeel(name)),   // pass：压过一句，不是落下那一下
        mark: (i, text) => { this.bad[q.options[i].id] = text; if (!draw) this.setData({ word: text || '不是这一句' }); this.rows(); this.say(text || '不是这一句'); },
      });
      const r = this.data.receipt || {};
      this.seen = { seq: Number(r.seq) || 0, fail: Number(r.fail) || 0 };
      if (!r.all && r.pick && this.seen.seq && !(r.pick in this.bad)) this.bad[r.pick] = r.text || '';
      Object.keys(this.bad).forEach((id) => this.m.restore({ wrong: id, back: !this.flat }));
      if (this.flat) { const { g } = this.m; g.intro = false; g.shown = 1; if (g.a && g.b) { g.a.x = 0; g.b.x = 0; } }
      if (draw) draw.ink(this.m.g);
      if (r.all) this.m.restore({ right: q.multi ? r.picks : r.pick });
      else if (q.multi) this.m.restore({ on: this.kept });
      this.rows();
      this.kick();
    },
    close() {
      this.turn = (this.turn || 0) + 1;
      this.key = '';
      if (this.clk) { this.clk.stop(); this.tick.free(); }
      if (this.pen) this.pen.free();
      if (this.st) this.st.free(!this.on || !this.data.show || !this.data.data, !!this.surface);
      this._canvasNode = null;
      this.clk = null; this.tick = null; this.pen = null; this.st = null; this.m = null; this.pic = null; this.napAt = 0; this.unnap = null;
      this.busy(false);
    },
    // 透明的一格一格，给读屏用；坏掉的那句在这里写出服务器回的话，慢慢显出来，纸压扁时跟着淡掉
    box(r, see) { return `top:${r.y0}px;height:${r.H}px${this.pen && r.said ? `;opacity:${see}${this.data.reduced ? '' : ';transition:opacity .7s'}` : ''}`; },
    rows() {
      const { m } = this;
      const { options } = this.data.data;
      const first = !this.data.rows.length;
      this.see = null;
      this.setData({
        rows: m.g.rows.map((r, i) => {
          const gone = r.fail > 0 && !this.data.data.multi;
          const said = gone ? tail(this.bad[r.id] || '', this.data.area.w - 84, this.wide) : '';
          return { id: r.id, box: this.box(r, first || r !== m.g.sel ? 1 : 0), t: options[i].label, gone, said, on: !!r.on, name: r.on ? `${options[i].label}，已选` : gone ? `${options[i].label}，不是这一句。${said.replace('\n', '')}` : options[i].label };
        }),
      }, () => { if (this.m === m) this.see = {}; });
    },
    fade() {
      if (!this.see) return;
      let moved = false;
      const rows = this.data.rows.slice();
      this.m.g.rows.forEach((r, i) => {
        const see = Math.round(Math.max(0, 1 - r.s * 5) * 10) / 10;
        if (r.said && rows[i] && this.see[i] !== see) { this.see[i] = see; rows[i] = Object.assign({}, rows[i], { box: this.box(r, see) }); moved = true; }
      });
      if (moved) this.setData({ rows });
    },
    kick() {
      if (!this.clk || !this.m) return;
      if (!this.loop) this.loop = (dt, now) => {
        if (!this.m) return false;
        const on = this.m.step(dt, now);
        if (this.m && this.pen) { this.pen.paint(this.m.g, this.m.height); this.fade(); if (this.m.g.set && !this.pic) this.pic = this.snap(); }
        if (!on) this.nap(now);
        return on;
      };
      this.clk.kick(this.loop);
    },
    // 停帧以后到点叫醒，给示范用；一次只挂一个，手碰过、时刻变了就换掉
    nap(now) {
      const at = this.m && this.m.due ? this.m.due() : 0;
      if (at === this.napAt) return;
      if (this.unnap) this.unnap();
      this.napAt = at;
      this.unnap = at ? this.clk.after(at - now, () => { this.napAt = 0; this.unnap = null; this.kick(); }) : null;
    },
    hear(r) {
      if (!this.m || !r) return;
      const was = this.seen;
      this.seen = { seq: Number(r.seq) || 0, fail: Number(r.fail) || 0 };
      if (r.all) this.m.receive({ kind: 'win', picks: r.picks });
      else if (this.seen.seq > was.seq) this.m.receive({ kind: 'wrong', text: r.text || '', over: r.over, answers: r.answers || [] });
      else if (this.seen.fail > was.fail) { this.m.receive({ kind: 'back' }); this.say(''); }
      this.kick();
    },
    settled(d) {
      const seq = this.seen.seq;
      const { m, pen } = this;
      if (!d.ok) { if (this.data.data.multi) this.say(''); this.triggerEvent('settle', { seq }); return; }
      this.say('选对了');
      if (this.data.word) this.setData({ word: '' });
      if (!pen) { this.triggerEvent('settle', { seq, image: '', at: null }); return; }
      if (!this.pic) { pen.paint(m.g, m.height); this.pic = this.snap(); }
      const { at, image } = this.pic;
      image.then((src) => { if (this.m === m) this.triggerEvent('settle', { seq, image: src, at }); });
    },
    // 要在画完的同一刻叫，隔一帧画布就空了
    snap() {
      const at = this.pen.box(this.m.g);
      return { at, image: shot(this.st, { x: at.x, y: at.y - this.top, w: at.w, h: at.h }).catch(() => '') };
    },
    demo() { if (this.m) { this.m.demo(); this.kick(); } },
    nudge() { if (this.can() && this.m) { const fn = this.m.nudge || this.m.demo; if (fn) { const r = fn.call(this.m); this.kick(); return r !== false; } } return false; },
    skip() {
      if (!this.m) return;
      const { all, pick } = this.data.receipt || {};
      if (all && !this.m.g.over) this.m.restore({ right: this.data.data.multi ? this.data.receipt.picks : pick });
      if (all && !this.m.g.over) this.triggerEvent('settle', { seq: this.seen.seq });
    },
    // 外壳的按钮
    submit() { if (this.can() && this.m.submit) { this.m.submit(); this.kick(); } },
    save() { return { bad: this.bad, on: this.kept }; },
    say(live) { if (this.on) this.setData({ live }); },
    busy(on) { if (this.held !== on) { this.held = on; if (this.on) this.triggerEvent('busy', { on }); } },

    can() { return this.m && (this.data.phase === 'play' || this.data.phase === 'off'); },
    onDown(e) {
      if (!this.can()) return false;
      let took = false;
      e.changedTouches.forEach((t) => { if (this.m.down(t.identifier, t.clientX, t.clientY)) { took = true; this.busy(true); } });
      this.kick();
      return took;
    },
    onMove(e) { if (this.m) { e.changedTouches.forEach((t) => this.m.move(t.identifier, t.clientX, t.clientY)); this.kick(); } },
    onUp(e) {
      if (!this.m) return;
      e.changedTouches.forEach((t) => this.m.up(t.identifier));
      if (!e.touches.length) this.busy(false);
      this.kick();
    },
    onCancel() { if (this.m) { this.m.cancel(); this.busy(false); this.kick(); } },
    // 没有画布时点一下就选
    onPick(e) { if (this.can()) { this.m.choose(Number(e.currentTarget.dataset.i)); this.kick(); } },
  }, ['onDown', 'onMove', 'onUp', 'onCancel']),
}));
