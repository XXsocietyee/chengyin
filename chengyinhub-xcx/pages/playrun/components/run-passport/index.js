'use strict';
/* run-passport · 护照。还没有挂上：run-stage 的 card 那一步现在仍是 run-card。
   属性 show look pal reduced data。data：{ trips:[model.passport 的结果], at }。
   data 由外面拼：在故事页用 model.passport(run, 站点接口的 data)，在票夹用 model.load({send, topicId})。
   事件：feel{name:'snap'} 一页落稳；time{step, ms, face} 每一步花了多少毫秒，给真机量用。
   取数在 model.js，翻页的数在 book.js，翻的那一下在 turn-gl.js，一面纸画什么在 page.js。 */
const base = require('../../core/base-behavior.js');
const { canvasClock } = require('../../core/clock.js');
const { pickCanvas, fitScale, sizeCanvas, freeCanvas } = require('../../core/canvas.js');
const { faces } = require('./model.js');
const { createBook } = require('./book.js');
const { createTurn } = require('./turn-gl.js');
const { paint } = require('./page.js');

const RATIO = 1.63;      // 一页宽比高
const LIFT = 0.42;       // 纸掀起来会比书大，画布上下多留一页的这么多
const TAP = 6;           // 手指动不到这么多像素算点一下
const FADE = 160;
const INK = '#1d2f8f';

// 页宽占屏宽 92%，矮屏按高度收
function layout(sw, sh) {
  const pw = Math.floor(Math.min(sw * 0.92, sh * 0.86 / (2 / RATIO)));
  const ph = Math.round(pw / RATIO);
  const pad = Math.round(ph * LIFT);
  return { pw, ph, x: Math.round((sw - pw) / 2), w: sw, h: 2 * ph + 2 * pad, mid: ph + pad, top: Math.round(sh / 2 - ph - pad) };
}

Component({
  behaviors: [base],
  data: { on: false, box: null, turning: false, faded: false, up: false, shift: 0, say: '' },
  observers: {
    'show, data'(show) { if (show) this._open(); else this._close(); },
  },
  lifetimes: {
    attached() { this._ready = true; if (this.data.show) this._open(); },
    detached() { this._ready = false; this._close(); },
  },
  pageLifetimes: { hide() { this._rest(); }, resize() { if (this.data.on) this._open(); } },
  methods: {
    _open() {
      const { trips, at } = this.data.data || {};
      if (!this._ready || !trips || !trips.length) return;
      this._close();
      const win = wx.getWindowInfo();
      const all = faces(trips);
      const job = { all, box: layout(win.windowWidth, win.windowHeight), dpr: win.pixelRatio || 2, sheets: new Map(), book: createBook(all.length, at || 0), clock: canvasClock(null) };
      this._job = job;
      this.setData({ on: true, box: job.box, turning: false, faded: false }, () => this._mount(job));
    },
    async _mount(job) {
      const [up, down, gl] = await Promise.all(['#up', '#down', '#turn'].map((id) => pickCanvas(this, id)));
      if (this._job !== job) return;
      const { pw, ph, w, h } = job.box;
      job.flat = [up, down].map((q) => q && q.canvas);
      job.flat.forEach((c) => { if (c) job.k = sizeCanvas(c, pw, ph, job.dpr); });
      if (gl && !this.data.reduced) this._bend(job, gl.canvas, w, h);
      this._lay(job);
    },
    // 拿不到 WebGL 就淡过去，不影响看
    _bend(job, canvas, w, h) {
      try {
        const k = fitScale(w, h, Math.min(job.dpr, 2)); // 翻的时候看不出两倍和三倍
        canvas.width = Math.round(w * k);
        canvas.height = Math.round(h * k);
        const ctx = canvas.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: true });
        if (!ctx) return;
        job.turn = createTurn(ctx, job.box, k);
        job.glCanvas = canvas;
        job.clock = canvasClock(canvas);
      } catch (e) { job.turn = null; }
    },

    // 一面纸只画一次，留着给静止的画布和贴图用
    _sheet(job, i) {
      const face = job.all[i];
      if (!face) return null;
      if (!job.sheets.has(i)) {
        const t = Date.now();
        const c = wx.createOffscreenCanvas({ type: '2d', width: 1, height: 1 });
        const { pw, ph } = job.box;
        const k = sizeCanvas(c, pw, ph, job.dpr);
        const ctx = c.getContext('2d');
        ctx.scale(k, k);
        paint(ctx, { w: pw, h: ph }, face, INK);
        job.sheets.set(i, c);
        this._time('paint', t, face.kind);
      }
      return job.sheets.get(i);
    },
    _time(step, from, face) { this.triggerEvent('time', { step, ms: Date.now() - from, face: face || '' }); },

    // 摊平：把这一刻的两面摆到二维画布上，收起翻页那张
    _lay(job, then) {
      const v = job.book.view();
      [v.up, v.down].forEach((i, n) => {
        const c = job.flat[n];
        const sheet = c && this._sheet(job, i);
        if (sheet) c.getContext('2d').drawImage(sheet, 0, 0, c.width, c.height);
      });
      this.setData({ turning: false, up: !!job.all[v.up], shift: (v.open - 1) * job.box.ph / 2, say: this._say(job, v) }, then);
      this._ahead(job);
    },
    _say(job, v) {
      const face = job.all[v.down];
      const t = face.trip;
      return face.kind === 'cover' ? '护照，合着' : [t.route, t.from, t.to, t.date].filter(Boolean).join('，');
    },
    // 静下来以后把前后要露出来的面备好，一次一面，别挤在手指按下去那一刻
    _ahead(job) {
      if (!job.turn) return;
      const { at } = job.book;
      const want = [0, 1, 2, 3, -1, -2].map((n) => 2 * at + n).filter((i) => job.all[i] && !job.turn.has(i));
      if (!want.length) return;
      job.clock.wait(30).then((ok) => {
        if (!ok || this._job !== job || job.book.moving) return;
        this._load(job, want[0]);
        this._ahead(job);
      });
    },
    _load(job, i) {
      if (!job.all[i] || job.turn.has(i)) return;
      const sheet = this._sheet(job, i);
      const t = Date.now();
      job.turn.load(i, sheet);
      this._time('load', t, job.all[i].kind);
    },

    // ---- 翻 ----
    _run(job) {
      if (job.raf) return;
      job.last = job.clock.now();
      const frame = () => {
        job.raf = 0;
        if (this._job !== job) return;
        const now = job.clock.now();
        const ms = now - job.last;
        job.last = now;
        job.slow = Math.max(job.slow || 0, ms);
        const landed = job.book.step(ms);
        this._show(job);
        if (landed) {
          this.triggerEvent('time', { step: 'frame', ms: job.slow, face: '' });
          job.slow = 0;
          this._lay(job);
          this.fireFeel('snap');
          return;
        }
        job.raf = job.clock.raf(frame);
      };
      job.raf = job.clock.raf(frame);
    },
    _show(job) {
      const v = job.book.view();
      [v.up, v.down].concat(v.leaf ? [v.leaf.front, v.leaf.back] : []).forEach((i) => this._load(job, i));
      job.turn.draw(v);
      if (!this.data.turning && v.leaf) this.setData({ turning: true });
    },
    _turn(job, d) {
      if (job.turn) { if (job.book.turn(d)) this._run(job); return; }
      if (job.fading || !job.book.can(d)) return;
      job.fading = true;
      const { reduced } = this.data;
      this.setData({ faded: !reduced });
      job.clock.wait(reduced ? 0 : FADE).then((ok) => {
        if (!ok || this._job !== job) return;
        job.fading = false;
        job.book.jump(d);
        this._lay(job, () => this.setData({ faded: false }));
        this.fireFeel('snap');
      });
    },

    // ---- 手指。y 换成离中缝几页高；中缝按手指按下那一刻的算，拖的中间不跟着书挪 ----
    _y(t, touch) { return (t.clientY - touch.spine) / this._job.box.ph; },
    onDown(e) {
      const job = this._job;
      const t = e.touches[0];
      if (!job || !job.flat || e.touches.length > 1) return;
      job.touch = { spine: job.box.top + job.box.mid + (job.book.view().open - 1) * job.box.ph / 2, y: t.clientY, x: t.clientX, moved: false, tap: !job.book.moving };
      if (job.turn) job.book.grab(this._y(t, job.touch), Date.now());
    },
    onMove(e) {
      const job = this._job;
      const t = e.touches[0];
      if (!job || !job.touch || !t) return;
      const { touch } = job;
      if (Math.hypot(t.clientX - touch.x, t.clientY - touch.y) > TAP) touch.moved = true;
      if (!touch.moved) return;
      if (!job.turn) return;
      job.book.move(this._y(t, touch), Date.now());
      if (job.book.moving) this._run(job);
    },
    onUp(e) {
      const job = this._job;
      if (!job || !job.touch) return;
      const { touch } = job;
      job.touch = null;
      if (job.turn) job.book.drop();
      const t = e.changedTouches[0];
      if (!touch.moved && touch.tap) this._turn(job, this._y(t, touch) > 0 ? 1 : -1);
      else if (!job.turn && touch.moved && Math.abs(t.clientY - touch.y) > 40) this._turn(job, t.clientY < touch.y ? 1 : -1);
    },
    onCancel() { const job = this._job; if (job && job.touch) { job.touch = null; job.book.drop(); } },

    // 离开这一页时手指可能还按着：放开，让它自己落稳
    _rest() { this.onCancel(); },
    _close() {
      const job = this._job;
      if (!job) return;
      this._job = null;
      job.clock.free();
      if (job.turn) job.turn.free();
      (job.flat || []).concat(job.glCanvas, ...job.sheets.values()).forEach(freeCanvas);
      if (this._ready) this.setData({ on: false, turning: false });
    },
  },
});
