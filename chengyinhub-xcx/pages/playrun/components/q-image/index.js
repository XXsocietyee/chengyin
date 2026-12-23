'use strict';
// 选图。只做接线：手和状态在 engine/model.js，画在 engine/draw.js，取图在 engine/pics.js。接口见 ../q-shell/API.md
const base = require('../../core/base-behavior.js');
const { pick, dead } = require('../q-kit/pick.js');
const { canvasClock } = require('../../core/clock.js');
const { Clock } = require('../q-kit/clock.js');
const { stage } = require('../q-kit/stage.js');
const { open, ROOM } = require('./engine/run.js');
const S = require('./engine/shape.js');
const W = require('./who.js');

const SKY = 78;                                          // 镜片最高到这里，再往上是返回和提示
const low = (a) => Math.min(a.bottom, a.h - 38);         // 图的底边最低到哪
const foot = (a) => Math.min(a.h, low(a) + ROOM);         // 画布的底边：圈和水痕还要往下一点

Component({
  behaviors: [base],
  properties: {
    phase: { type: String, value: 'play' },
    receipt: { type: Object, value: null },
    area: { type: Object, value: null },
  },
  data: { gl: true, cv: '', rows: [], live: '', reader: false, who: -1, card: '', cards: [], won: false },
  observers: {
    'show, look, pal, reduced, area, data.**': function () { this.open(); },
    receipt(r) { this.hear(r); },
    // 外壳的「再交一次」：松开的圈重新合上
    phase(p) { if (this.r && p === 'judging') this.r.m.rejoin(false); },
  },
  lifetimes: {
    created() { this.bad = {}; },
    attached() {
      this.on = true;
      // 开着读屏时，每张图是一个能点的按钮，点一下就圈上；平时手指点是看，不能算作答
      if (wx.checkIsOpenAccessibility) wx.checkIsOpenAccessibility({ success: (r) => { if (this.on && r.open) this.setData({ reader: true }); } });
      this.open();
    },
    detached() { this.on = false; this.close(); },
  },
  pageLifetimes: {
    hide() { if (this.r) this.r.m.cancel(); },
    show() { if (this.r) this.r.kick(); },
  },
  methods: {
    open() {
      const { show, area: a, look, pal, reduced, data: q } = this.data;
      if (!this.on) return;
      if (!show || !q || !a || !a.w) { this.close(); return; }
      const ask = JSON.stringify([q.q, q.multi, q.options]);
      const key = [ask, look, pal, reduced, a.w, a.top, a.bottom, this.data.gl].join('|');
      if (key === this.key) return;
      if (ask !== this.ask) { this.bad = {}; this.kept = null; this.ask = ask; if (q.suspects) this.setData({ who: -1 }); }   // 换了题；只是转屏、换配色，圈错过的还在
      this.close();
      this.key = key;
      const top = Math.max(0, a.top - ROOM);
      const up = Math.max(0, top - SKY);
      this.setData({ cv: `top:${top - up}px;height:${foot(a) - top + up}px`, rows: [], live: '', card: q.suspects ? W.box(q.suspects, a) : '', cards: q.suspects || [], won: false }, () => {
        if (this.key !== key) return;
        pick(this, this.data.gl ? '.qi__cv--gl' : '.qi__cv--2d').then((r) => { if (this.on && this.key === key && r) this.start(r.canvas, top, up); }).catch(() => dead(this));
      });
    },
    start(canvas, top, up) {
      const { area: a, look, pal, reduced, data: q, gl } = this.data;
      const H = foot(a) - top;
      const st = stage(canvas, { w: a.w, h: H + up, dpr: Math.min(2, a.dpr || 2), type: gl ? 'webgl' : '2d' });
      const flat = () => { this.close(); this.setData({ gl: false }, () => this.open()); };
      this.top = top;
      this.st = st;
      this.tick = canvasClock(canvas);
      this.clk = Clock({ clock: this.tick, reduced });
      if (gl && !st.gl) { flat(); return; }
      try {
        this.r = open({
          st, clock: this.clk, look, pal, reduced, multi: q.multi, options: q.options, W: a.w, H, up, top, y1: (q.suspects ? Math.min(low(a), W.top(q.suspects, a) - W.NAME) : low(a)) - top, peak: a.peak ? a.peak - top : null, room: a.h - 228, flat,
          say: () => this.room(),
          lost: q.suspects ? () => { if (this.on && this.key) this.triggerEvent('lost'); } : null,
          answer: (i) => { this.see(i); this.say('在等结果'); this.triggerEvent('answer', { answer: q.multi ? { indexes: i } : { index: i } }); },
          ready: (label) => this.triggerEvent('ready', { on: !!label, label }),
          changed: (list) => { this.kept = list; this.names(); },
          settle: (d) => this.settled(d),
          feel: (name) => { if (name === 'right' && q.suspects) this.setData({ won: true }); this.fireFeel(name); },
          busy: (on) => { if (this.on) this.triggerEvent('busy', { on }); },
          step: (n) => this.triggerEvent('step', { n, total: 1 }),
          loaded: (d) => this.rows(d),
        });
      } catch (_) { if (gl) flat(); return; }   // 着色器没编过
      const r = this.data.receipt || {};
      this.seen = { seq: Number(r.seq) || 0, fail: Number(r.fail) || 0 };
      const at = (id) => q.options.findIndex((x) => x.id === id);
      if (!r.all && r.pick && this.seen.seq) this.bad[r.pick] = true;
      const { m } = this.r;
      if (q.multi) { const list = r.all ? r.picks.map(at) : this.kept || []; if (r.all || list.length) m.restore({ picks: list, done: !!r.all }); return; }
      const wrong = Object.keys(this.bad).map(at);
      if (r.all || wrong.length) m.restore({ wrong, right: r.all ? at(r.pick || r.answer) : -1, done: !!r.all });
    },
    close() {
      this.key = '';
      if (this.r) { this.r.m.cancel(); this.r.free(); }
      if (this.clk) { this.clk.stop(); this.tick.free(); }
      if (this.st) this.st.free();
      this.r = null; this.clk = null; this.tick = null; this.st = null;
    },
    rows({ R }) {
      const { options, suspects } = this.data.data;
      this.setData({
        rows: R.map((r, i) => {
          const c = Math.abs(Math.cos(r.a));
          const s = Math.abs(Math.sin(r.a));
          const w = r.w * c + r.h * s;
          const h = r.w * s + r.h * c;
          const t = suspects ? W.read(suspects[i]) : options[i].alt || options[i].label;
          return { id: options[i].id, name: `圈第 ${i + 1} 张${t ? `，${t}` : ''}`, box: `left:${r.x - w}px;top:${this.top + r.y - h}px;width:${w * 2}px;height:${h * 2}px`, label: suspects ? options[i].label : '', tag: `left:${r.x - w - 12}px;top:${this.top + r.y + h + 3}px;width:${w * 2 + 24}px` };
        }),
      }, () => { if (this.r) this.names(); });
    },
    // 多选：圈着的那几张，读屏念「已圈」
    names() {
      const p = {};
      this.data.rows.forEach((r, i) => { const on = (this.kept || []).indexOf(i) >= 0; if (!!r.on !== on) { p[`rows[${i}].on`] = on; p[`rows[${i}].name`] = on ? `已圈，${r.name}` : r.name.replace(/^已圈，/, ''); } });
      if (Object.keys(p).length) this.setData(p);
    },
    submit() { if (this.r && (this.data.phase === 'play' || this.data.phase === 'off')) this.r.m.submit(); },
    // 答对以后那几句要占多高，推近的时候给它留出来
    room() {
      const w = this.data.area.w - 60;
      const h = String((this.data.receipt || {}).text || '').split('\n').filter(Boolean).reduce((s, t) => s + Math.ceil((t.length * 16.6) / w) * 28.4 + 9, 0);
      return h ? h + 28 : 0;
    },
    hear(r) {
      if (!this.r || !r) return;
      const { m } = this.r;
      const was = this.seen;
      this.seen = { seq: Number(r.seq) || 0, fail: Number(r.fail) || 0 };
      if (r.all) m.receive({ kind: 'win', picks: (r.picks || []).map((id) => this.data.data.options.findIndex((x) => x.id === id)).sort((a, b) => a - b), pick: this.data.data.options.findIndex((x) => x.id === r.pick) });
      else if (this.seen.seq > was.seq) m.receive({ kind: 'wrong', over: r.over, answers: (r.answers || []).map((id) => this.data.data.options.findIndex((x) => x.id === id)), pick: this.data.data.options.findIndex((x) => x.id === r.pick) });
      else if (this.seen.fail > was.fail) { this.say('没交上'); m.receive({ kind: 'back' }); }
    },
    settled(d) {
      const { seq } = this.seen;
      const { r, top } = this;
      const { m } = r;
      const box = { low: this.data.card ? low(this.data.area) : top + m.low(), floor: low(this.data.area), cw: m.cw() };
      if (!d.ok && this.data.data.multi) { this.say(''); this.triggerEvent('settle', { seq, box }); return; }
      if (!d.ok) {
        if (d.pick >= 0) { this.bad[this.data.data.options[d.pick].id] = true; this.say(`第 ${d.pick + 1} 张不是`); }
        this.triggerEvent('settle', { seq, box });
        return;
      }
      this.say('圈对了');
      const at = d.at ? { x: d.at.x, y: top + d.at.y, w: d.at.w, h: d.at.h } : null;
      Promise.resolve(d.image || '').then((image) => { if (this.r === r) this.triggerEvent('settle', { seq, image, at, box }); });
    },
    demo() { if (this.r) this.r.m.demo(); },
    // 判对可能在「没交上」以后才到：外壳直接叫这里，摆成圈好的样子，再说一声演完
    skip() { if (this.r) { this.hear(this.data.receipt); this.r.m.skip(); } },
    say(live) { if (this.on) this.setData({ live }); },

    // 指认：手碰到谁，下面就写谁；松手也留着，好读完
    see(i) { if (this.data.card && i >= 0 && i !== this.data.who) this.setData({ who: i }); },
    at(t) { return [t.clientX, t.clientY - this.top]; },
    onDown(e) { const t = e.changedTouches[0]; if (this.r && this.data.card) this.see(S.hit(this.r.m.home(), this.at(t))); if (this.r) this.r.m.down(t.identifier, this.at(t)); },
    onMove(e) { if (this.r) e.changedTouches.forEach((t) => this.r && this.r.m.move(t.identifier, this.at(t))); },
    onUp(e) { if (this.r) e.changedTouches.forEach((t) => this.r && this.r.m.up(t.identifier)); },
    onCancel() { if (this.r) this.r.m.cancel(); },
    onPick(e) { if (this.r) this.r.m.choose(Number(e.currentTarget.dataset.i)); },
  },
});
