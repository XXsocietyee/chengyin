'use strict';
// 选图。只做接线：手和状态在 engine/model.js，画在 engine/draw.js，取图在 engine/pics.js。接口见 ../q-shell/API.md
const base = require('../../core/base-behavior.js');
const { query, imageFault } = require('../../../../utils/quiz-canvas.js');
const { canvasClock } = require('../../core/clock.js');
const { Clock } = require('../q-kit/clock.js');
const { stage } = require('../q-kit/stage.js');
const { edge } = require('../q-kit/touch.js');
const { hold } = require('../../core/fonts.js');
const { open, ROOM } = require('./engine/run.js');

const SKY = 78;                                          // 镜片最高到这里，再往上是返回和提示
const low = (a) => Math.min(a.bottom, a.h - 38);         // 图的底边最低到哪
const foot = (a) => Math.min(a.h, low(a) + ROOM);         // 画布的底边：圈和水痕还要往下一点

Component(require('../q-kit/frame.js')({
  behaviors: [base],
  properties: {
    dice: { type: Boolean, value: true },
  },
  data: { gl: true, cv: '', rows: [], live: '', reader: false },
  observers: {
    'show, look, pal, dice, reduced, area, data.**': function () { this.open(); },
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
  methods: edge({
    frameError() {
      if (this.properties.frame && !this._goneFrame) this.triggerEvent('close');
    },
    frameLoad(e) {
      const f = this.properties.frame;
      if (!f || this._goneFrame) return;
      const { width, height } = e.detail;
      if (!(width > 0 && height > 0 && Number.isFinite(width / height))) return this.frameError();
      const { ratio } = require('./engine/pics.js');
      const { layout, inBox } = require('./engine/shape.js');
      const { MATS, TILT } = require('./engine/model.js');
      const ar = this._ratios || (this._ratios = Array(f.rows.length).fill(1));
      ar[e.currentTarget.dataset.i] = ratio(e.detail);
      const h = Math.max(240, f.height - 110);
      const tilt = TILT[MATS[f.look]] || [];
      const boxes = layout(ar, 0, h, f.width, true).map((r, i) => {
        const { x, y, w, h } = inBox(r, ar[i]);
        return `left:${x - w}px;top:${y - h}px;width:${w * 2}px;height:${h * 2}px;transform:rotate(${(tilt[i] || 0) * .4}deg)`;
      });
      this.setData({ print: { boxes, h } });
    },
    open() {
      const { show, area: a, look, pal, dice, reduced, data: q } = this.data;
      if (!this.on) return;
      if (!show || !q || !a || !a.w) { this.close(); return; }
      const ask = JSON.stringify([q.q, q.multi, q.options]);
      const key = [ask, look, pal, dice, reduced, a.w, a.top, a.bottom, this.data.gl, hold(ask, look, () => this.open())].join('|');
      if (key === this.key) return;
      if (ask !== this.ask && this.data.plain) this.setData({ plain: false, backup: [] });
      if (ask !== this.ask) { const k = (this.ask == null && this.data.keep) || {}; this.bad = Object.assign({}, k.bad); this.kept = k.on || null; this.ask = ask; }   // 换了题；只是转屏、换配色，圈错过的还在
      this.close();
      const turn = this.turn;
      this.key = key;
      const top = Math.max(0, a.top - ROOM);
      const up = Math.max(0, top - SKY);
      this.setData({ cv: `top:${top - up}px;height:${foot(a) - top + up}px`, rows: [], live: '' }, () => {
        if (this.turn !== turn) return;
        const gl = this.data.gl;
        query(this, gl ? '.qi__cv--gl' : '.qi__cv--2d').then(canvas => {
          if (this.turn !== turn) return;
          if (!canvas && gl) return this.setData({ gl: false }, () => this.open());
          if (!canvas) return this.triggerEvent('dead');
          this._canvasNode = canvas;
          this.start(canvas, top, up);
        }).catch(() => {
          if (this.turn === turn) this.triggerEvent('dead');
        });
      });
    },
    cover(why, missing) {
      const R = this.r.m.home();
      const options = this.data.data.options;
      imageFault(why);
      this.setData({ plain: true, backup: R.map((r, i) => ({
        id: options[i].id, src: !missing || missing[i] ? options[i].img : '',
        text: options[i].alt || options[i].label || '第 ' + (i + 1) + ' 张',
        box: `left:${r.x-r.w}px;top:${this.top+r.y-r.h}px;width:${2*r.w}px;height:${2*r.h}px`,
      })) });
    },
    imageError() { console.warn('[q-image] native-error'); },
    start(canvas, top, up) {
      const { area: a, look, pal, dice, reduced, data: q, gl } = this.data;
      const H = foot(a) - top;
      const st = stage(canvas, { w: a.w, h: H + up, dpr: Math.min(2, a.dpr || 2), type: gl ? 'webgl' : '2d' });
      const flat = (why) => {
        if (this.r) this.cover(why);
        else imageFault(why);
        if (!gl) { if (!this.r) this.triggerEvent('dead'); return; }
        this.close(true);
        this.setData({ gl: false }, () => this.open());
      };
      this.top = top;
      this.st = st;
      this.tick = canvasClock(canvas, !gl);
      this.clk = Clock({ clock: this.tick, reduced });
      if (gl && !st.gl) { flat('context'); return; }
      // 和画布的 RAF 分开走。空画布也会报到，等整题有图的那一帧才撤普通图。
      let watch = this.tick.later?.(800, () => {
        // 普通图露出就要能选。沿用迟图补位逻辑，不能再等齐图或等下一帧。
        const r = this.r;
        try { r.start(true); } catch (_) { flat('crop'); return; }
        if (this.r === r) this.cover('pending');
      });
      try {
        this.r = open({
          st, clock: this.clk, look, pal, dice, reduced, multi: q.multi, options: q.options, W: a.w, H, up, top, y1: low(a) - top, peak: a.peak ? a.peak - top : null, floor: a.bottom - 78 - top, room: a.h - 228, flat,
          say: () => this.room(),
          answer: (i) => { this.say('在等结果'); this.triggerEvent('answer', { answer: q.multi ? { indexes: i } : { index: i } }); },
          ready: (label) => this.triggerEvent('ready', { on: !!label, label }),
          changed: (list) => { this.kept = list; this.names(); },
          settle: (d) => this.settled(d),
          feel: (name) => { if (name === 'wrong') this.triggerEvent('feel', { name, box: this.box() }); else this.fireFeel(name); },   // 「错」带上图排到多低：减弱动态的宠物这一刻就来，不等那一圈坏完
          busy: (on) => { if (this.on) this.triggerEvent('busy', { on }); },
          step: (n) => this.triggerEvent('step', { n, total: 1 }),
          loaded: (d) => {
            this.rows(d);
            watch?.();
            watch = this.tick.later?.(650, () => flat('raf'));
          },
          painted: (plain) => {
            watch?.();
            if (plain.some(Boolean)) this.cover('missing', plain);
            else if (this.data.plain) this.setData({ plain: false, backup: [] });
          },
        });
      } catch (_) { watch?.(); flat('init'); return; }   // 着色器没编过
      const r = this.data.receipt || {};
      this.seen = { seq: Number(r.seq) || 0, fail: Number(r.fail) || 0 };
      const at = (id) => q.options.findIndex((x) => x.id === id);
      if (!r.all && r.pick && this.seen.seq) this.bad[r.pick] = true;
      const { m } = this.r;
      if (this.want && !r.all) m.demo();
      if (q.multi) { const list = r.all ? r.picks.map(at) : this.kept || []; if (r.all || list.length) m.restore({ picks: list, done: !!r.all }); return; }
      const wrong = Object.keys(this.bad).map(at);
      if (r.all || wrong.length) m.restore({ wrong, right: r.all ? at(r.pick || r.answer) : -1, done: !!r.all });
    },
    close(discard = !this.on || !this.data.show || !this.data.data) {
      this.turn = {};
      this.key = '';
      if (this.r) { this.r.m.cancel(); this.r.free(); }
      if (this.clk) { this.clk.stop(); this.tick.free(); }
      const gl = this.st?.gl;
      if (this.st) this.st.free(discard);
      if (gl && discard) {
        if (gl.isContextLost?.()) console.info('[q-image] lost');
        else console.info('[q-image] loss-unconfirmed');
      }
      this._canvasNode = null;
      this.r = null; this.clk = null; this.tick = null; this.st = null;
    },
    rows({ R }) {
      const { options } = this.data.data;
      this.setData({
        rows: R.map((r, i) => {
          const c = Math.abs(Math.cos(r.a));
          const s = Math.abs(Math.sin(r.a));
          const w = r.w * c + r.h * s;
          const h = r.w * s + r.h * c;
          const t = options[i].alt || options[i].label;
          return { id: options[i].id, name: `圈第 ${i + 1} 张${t ? `，${t}` : ''}`, box: `left:${r.x - w}px;top:${this.top + r.y - h}px;width:${w * 2}px;height:${h * 2}px` };
        }),
      }, () => { if (this.r) this.names(); });
    },
    // 多选：圈着的那几张，读屏念「已圈」
    names() {
      const L = this.data.rows, on = (i) => (this.kept || []).indexOf(i) >= 0;
      if (L.some((r, i) => !!r.on !== on(i))) this.setData({ rows: L.map((r, i) => (!!r.on === on(i) ? r : Object.assign({}, r, { on: on(i), name: on(i) ? `已圈，${r.name}` : r.name.replace(/^已圈，/, '') }))) });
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
    // 宠物站哪要看图排到多低。图一摆好就知道
    box() { return this.r ? { low: this.top + this.r.m.low(), floor: low(this.data.area), cw: this.r.m.cw() } : null; },
    settled(d) {
      const { seq } = this.seen;
      const { r, top } = this;
      const box = this.box();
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
    // 外壳一出题就叫，画布可能还没到、字体到了又重开：记着，开好就演，不等下一轮
    demo() { this.want = this.data.dice; if (this.r) this.r.m.demo(); },
    nudge() { if (this.r && this.data.phase === 'play') { const fn = this.r.m.nudge || this.r.m.demo; if (fn) return fn.call(this.r.m) !== false; } return false; },
    // 判对可能在「没交上」以后才到：外壳直接叫这里，摆成圈好的样子，再说一声演完
    skip() { if (this.r) { this.hear(this.data.receipt); this.r.m.skip(); } },
    save() { return { bad: this.bad, on: this.kept }; },
    say(live) { if (this.on) this.setData({ live }); },

    at(t) { return [t.clientX, t.clientY - this.top]; },
    onDown(e) { const t = e.changedTouches[0]; this.want = false; return !!this.r && !!this.r.m.down(t.identifier, this.at(t)); },
    onMove(e) { if (this.r) e.changedTouches.forEach((t) => this.r && this.r.m.move(t.identifier, this.at(t))); },
    onUp(e) { if (this.r) e.changedTouches.forEach((t) => this.r && this.r.m.up(t.identifier)); },
    onCancel() { if (this.r) this.r.m.cancel(); },
    onPick(e) { if (this.r) this.r.m.choose(Number(e.currentTarget.dataset.i)); },
  }, ['onDown', 'onMove', 'onUp', 'onCancel']),
}));
