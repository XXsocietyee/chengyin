// run-points · 分点数：骰子碎成光点，拼成一排心、闪电、星，两个把手拨开三份。盖在 run-duel 上面，光点自己有一块二维画布。
const { createPoints } = require('./engine/flow.js');
const { dress } = require('./engine/dress.js');
const host = require('../run-open/engine/host.js');
const { screen } = require('../run-open/screen.js');
const { pickCanvas, sizeCanvas, freeCanvas } = require('../../core/canvas.js');
const base = require('../../core/base-behavior.js');
const sky = require('./sky.js');
const LATE = 400;   // 画布这么久还没来，先用普通视图摆出图形
const small = (width, height) => wx.createOffscreenCanvas({ type: '2d', width, height });

// data：go hp sta luck：换掉默认的字
Component({
  options: { virtualHost: true },   // 层级和掷骰那层在同一处比：手机上组件外壳会自成一层
  behaviors: [base, sky.behavior],
  properties: host.extra,
  data: { vars: '', light: false, hands: '', back: false, on: false, top: 0, tall: 682, w: 342, cells: [], cols: [], knobs: [{ j: 0, x: 0, dx: 0 }, { j: 1, x: 0, dx: 0 }], grip: '', knobOn: false, ready: false, sent: false, gone: false, hot: false, grab: -1, go: '', dust: [], flat: false, away: false },
  observers: {
    'look, pal': function (look, pal) { const d = dress(look, pal); if (d.vars !== this.data.vars) this.setData({ vars: d.vars, light: d.light, hands: d.hands }); },
    'show, run, data, geo, look, pal, reduced, pet, petName': function () { this._sync(); },
  },
  lifetimes: {
    attached() {
      this._sky = sky.ok(this); this._win = screen(); this._clock = host.clock();
      this._flow = createPoints({
        clock: this._clock,
        io: {
          ui: q => { this._ui(q); if (q.on) this._canvas(); if (q.on === false) this._drop(); },
          cue: (who, act, args) => this.triggerEvent('cue', { who, do: act, args }),
          feel: name => this.fireFeel(name),
          act: (type, payload) => this.fireAct(type, payload),
          done: d => this.fireDone(d),
          paint: dust => this._paint(dust),
        },
      });
      this._sync();
    },
    detached() { if (this._flow) this._flow.free(); this._flow = null; if (this._clock) this._clock.free(); this._clock = null; clearTimeout(this._cutAt); this._drop(); },
  },
  pageLifetimes: {
    hide() { clearTimeout(this._late); if (this._cut) this._skyFree(); if (this._clock) this._clock.pause(); this.setData({ away: true }); },
    show() { if (this._clock) this._clock.resume(); this.setData({ away: false }); if (this.data.on && !this._cv) this._soon(); },
  },
  methods: {
    /* 每帧只送变了的那一两样；换步骤时整份送。字段一个个写出来，检查器才核对得到 */
    _ui(q) {
      const k = Object.keys(q), only = (...a) => k.every(x => a.includes(x)), v = Object.assign({}, this.data, q);
      if (q.knobs) v.knobs = q.knobs.map((x, j) => ({ j, x: x.x, dx: x.dx }));   // 要有自己的 key：Skyline 不认 index，会不重画
      const g = this._flow && this._flow.grip, held = !!g && g[0] >= 0, sent = this._sky ? () => this._skyPut() : undefined;
      /* 手里拿着的时候把手归渲染层挪：拿起、放下各送一次 grip，中间只送过了线的数字 */
      if (held) v.knobs = this.data.knobs;
      if (!held || q.grab !== undefined) v.grip = this._sky || !g ? '' : this._grip().join();
      if (only('knobs')) this.setData({ knobs: v.knobs, grip: v.grip }, sent);
      else if (only('cols')) this.setData({ cols: v.cols });
      else if (only('dust')) this.setData({ dust: v.dust });
      else if (only('cells', 'cols', 'knobs')) { if (held) this.setData({ cells: v.cells, cols: v.cols }, sent); else this.setData({ cells: v.cells, cols: v.cols, knobs: v.knobs, grip: v.grip }, sent); }
      else this.setData({ back: v.back, on: v.on, top: v.top, tall: v.tall, w: v.w, cells: v.cells, cols: v.cols, knobs: v.knobs, grip: v.grip, knobOn: v.knobOn, ready: v.ready, sent: v.sent, gone: v.gone, hot: v.hot, grab: v.grab, go: v.go, dust: v.dust }, sent);
    },
    /* engine 给的那一串，中间插上这一条离屏幕左边多远 */
    _grip() { const g = this._flow.grip; return g ? g.slice(0, 6).concat(this._left(), g.slice(6)) : [-1, 0, 0, 0, 0, 0]; },
    _sync() { if (this._flow) this._flow.update(Object.assign(host.props(this.data, this._win), { light: dress(this.data.look, this.data.pal).light })); },
    /* 光点的画布。模拟器的 Skyline 查画布一直不回话：等一会儿先出普通视图，晚到了再换上来 */
    _canvas() {
      this._drop(); const mine = this._turn = (this._turn || 0) + 1;
      this._soon();
      pickCanvas(this, '.rp__cv').then(r => {
        if (mine !== this._turn) { if (r) freeCanvas(r.canvas); return; }
        clearTimeout(this._late); if (!r) { this.setData({ flat: true }); return; }
        this._cv = r.canvas; this._size = { w: r.w, h: r.h, top: this.data.top }; this._k = sizeCanvas(r.canvas, r.w, r.h, Math.min(this._win.dpr || 2, 2)); this._pen = r.canvas.getContext('2d');
        this.setData({ flat: false }); if (this._flow) this._flow.repaint();
      });
    },
    _soon() { clearTimeout(this._late); this._late = setTimeout(() => { if (this.data.on && !this._cv) this.setData({ flat: true }); }, LATE); },
    _paint(dust) {
      const c = this._pen, s = this._size; if (!c) return;
      if (dust) dust.draw(c, this._k, s.top, s.w, s.h, small); else { c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, this._cv.width, this._cv.height); }
    },
    _drop() { this._turn = (this._turn || 0) + 1; clearTimeout(this._late); freeCanvas(this._cv); this._cv = this._pen = null; },
    _left() { return (this._win.W - this.data.w) / 2; },
    _x(e) {
      const t = (e.touches && e.touches[0]) || (e.changedTouches && e.changedTouches[0]);
      return t ? t.clientX : this._left();
    },
    /* 一次手指挪动：数字、光点归 engine；Skyline 再告诉 UI 线程一声 */
    _slide(x) { this._flow.move(x - this._left()); if (this._sky) this._skyPut(x, 1); },
    onDown(e) {
      if (!this._flow) return;
      const x = this._x(e); this._cut = false; clearTimeout(this._cutAt);
      if (this._sky) { this._solo = e.touches.length < 2; this._m = (this._m || 0) + sky.OLD; this._fx = x; }
      this._flow.down(x - this._left());
    },
    onMove(e) { if (!this._flow) return; if (this._sky) this._solo = e.touches.length < 2; this._slide(this._x(e)); },
    onUp(e) { if (!this._flow) return; if (this._sky && e && e.type === 'touchcancel') { this._skyCut(); return; } this._cut = false; clearTimeout(this._cutAt); this._flow.up(); },
    onAdd(e) { if (this._flow) this._flow.add(e.currentTarget.dataset.k); },
    onGo() { if (this._flow) this._flow.go(); },
    onHurry() { if (this._flow) this._flow.hurry(); },
    /** 页面知道没交上去时叫一下，玩家马上能再点；不叫也会在八秒后自己放开 */
    fail() { if (this._flow) this._flow.fail(); },
  },
});
