// run-points · 分点数：骰子碎成光，飞成心、闪电、星，各配一个数字；下面一根分三段的条，两个把手拨开三份。盖在 run-duel 上面，图形自己有一块二维画布。
const { createPoints } = require('./engine/flow.js');
const { dress } = require('./engine/dress.js'), { pics } = require('./engine/dust.js');
const host = require('../run-open/engine/host.js');
const { screen } = require('../run-open/screen.js');
const { canvasClock } = require('../../core/clock.js'), { hold } = require('../run-open/engine/hold.js');
const { pickCanvas, sizeCanvas, freeCanvas } = require('../../core/canvas.js');
const base = require('../../core/base-behavior.js');
const LATE = 400;   // 画布这么久还没来，先用普通视图摆出图形
/* 每一格跟着画布自己的节拍走，比 16 毫秒的定时器稳；画布没了，还没跑的那一格换回定时器 */
function beat() {
  let cv = null; const live = new Map(); let n = 0;
  const arm = (id, f) => { const c = cv, go = () => { live.delete(id); f(); }; live.set(id, c ? { f, c, id: c.requestAnimationFrame(go) } : { f, id: setTimeout(go, 16) }); }, drop = q => (q.c ? q.c.cancelAnimationFrame(q.id) : clearTimeout(q.id));
  return { requestAnimationFrame(f) { arm(++n, f); return n; }, cancelAnimationFrame(id) { const q = live.get(id); if (q) { live.delete(id); drop(q); } }, use(c) { if (c && !c.requestAnimationFrame) c = null; if (c === cv) return; cv = c; [...live].forEach(([id, q]) => { drop(q); arm(id, q.f); }); } };
}
const small = (width, height) => wx.createOffscreenCanvas({ type: '2d', width, height });

// data：go hp sta luck：换掉默认的字
Component({
  options: { virtualHost: true },   // 层级和掷骰那层在同一处比：手机上组件外壳会自成一层
  behaviors: [base],
  properties: host.extra,
  data: { vars: '', light: false, hand: '', arrows: ['', ''], pics: {}, digs: [], size: 52, icon: 40, back: false, on: false, top: 0, tall: 682, w: 342, parts: [], cols: [], knobs: [{ j: 0, x: 0, dx: 0 }, { j: 1, x: 0, dx: 0 }], knobOn: false, ready: false, sent: false, gone: false, hot: false, grab: -1, go: '', dust: [], flat: false, away: false },
  observers: {
    'look, pal': function (look, pal) { const d = dress(look, pal); if (d.vars !== this.data.vars) this.setData({ vars: d.vars, light: d.light, hand: d.hand, arrows: d.arrows });
      if (this.data.flat) this._plain(); },
    'show, run, data, geo, look, pal, reduced, pet, petName': function () { this._sync(); },
  },
  lifetimes: {
    attached() {
      this._win = screen(); this._clock = hold(canvasClock(this._beat = beat()));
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
    detached() { if (this._flow) this._flow.free(); this._flow = null; if (this._clock) this._clock.free(); this._clock = null; this._drop(); },
  },
  pageLifetimes: {
    hide() { clearTimeout(this._late); if (this._clock) this._clock.pause(); this.setData({ away: true }); },
    show() { if (this._clock) this._clock.resume(); this.setData({ away: false }); if (this.data.on && !this._cv) this._soon(); },
  },
  methods: {
    /* 每帧只送变了的那一两样；换步骤时整份送。字段一个个写出来，检查器才核对得到 */
    _ui(q) {
      /* 有画布时把手画在画布上，拖着走一下都不发 */
      const last = this._last = Object.assign(this._last || {}, q); if (!this.data.flat) { delete q.knobs; delete q.grab; }
      const k = Object.keys(q); if (!k.length) return; const only = (...a) => k.every(x => a.includes(x)), v = Object.assign({}, this.data, last);
      if (last.knobs) v.knobs = last.knobs.map((x, j) => ({ j, x: x.x, dx: x.dx, l: x.l, r: x.r }));   // 要有自己的 key：Skyline 不认 index，会不重画
      if (only('knobs')) this.setData({ knobs: v.knobs });
      else if (only('cols')) this.setData({ cols: v.cols });
      else if (only('dust')) this.setData({ dust: v.dust });
      else if (only('cols', 'knobs')) this.setData({ cols: v.cols, knobs: v.knobs });
      else this.setData({ back: v.back, on: v.on, top: v.top, tall: v.tall, w: v.w, size: v.size, icon: v.icon, digs: v.digs, cols: v.cols, knobs: v.knobs, knobOn: v.knobOn, ready: v.ready, sent: v.sent, gone: v.gone, hot: v.hot, grab: v.grab, go: v.go, dust: v.dust });
    },
    _sync() { if (this._flow) this._flow.update(Object.assign(host.props(this.data, this._win), (d => ({ light: d.light, grip: d.grip }))(dress(this.data.look, this.data.pal)))); },
    /* 图形的画布。模拟器的 Skyline 查画布一直不回话：等一会儿先出普通视图，晚到了再换上来 */
    _canvas() {
      this._drop(); const mine = this._turn = (this._turn || 0) + 1;
      this._soon();
      pickCanvas(this, '.rp__cv').then(r => {
        if (mine !== this._turn) { if (r) freeCanvas(r.canvas); return; }
        clearTimeout(this._late); if (!r) { this._plain(); return; }
        this._cv = r.canvas; this._size = { w: r.w, h: r.h, top: this.data.top }; this._k = sizeCanvas(r.canvas, r.w, r.h, Math.min(this._win.dpr || 2, 2.2)); this._pen = r.canvas.getContext('2d');
        this._beat.use(r.canvas); this.setData({ flat: false }); if (this._flow) this._flow.repaint();
      });
    },
    _soon() { clearTimeout(this._late); this._late = setTimeout(() => { if (this.data.on && !this._cv) this._plain(); }, LATE); },
    _plain() { const d = this.data; this.setData({ flat: true, pics: pics(d.look || 'stardust', d.light) }); if (this._last) this._ui({ knobs: this._last.knobs, grab: this._last.grab }); if (this._flow) this._flow.repaint(); },
    _paint(dust) {
      const c = this._pen, s = this._size;
      if (!c) { if (this.data.flat) this.setData({ parts: dust ? dust.parts() : [] }); return; }      // 没有画布：一样的大小、位置、动作，换成普通视图
      if (dust) { this._dust = dust; dust.draw(c, this._k, s.top, s.w, s.h, small); } else { c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, this._cv.width, this._cv.height); }
    },
    _drop() { this._turn = (this._turn || 0) + 1; clearTimeout(this._late); if (this._beat) this._beat.use(null); freeCanvas(this._cv); if (this._dust) this._dust.free(); this._cv = this._pen = this._dust = null; },
    _x(e) {
      const t = (e.touches && e.touches[0]) || (e.changedTouches && e.changedTouches[0]);
      return t ? t.clientX - (this._win.W - this.data.w) / 2 : 0;
    },
    onDown(e) { if (this._flow) this._flow.down(this._x(e)); },
    onMove(e) { if (this._flow) this._flow.move(this._x(e)); },
    onUp() { if (this._flow) this._flow.up(); },
    onAdd(e) { if (this._flow) this._flow.add(e.currentTarget.dataset.k); },
    onGo() { if (this._flow) this._flow.go(); },
    onHurry() { if (this._flow) this._flow.hurry(); },
    /** 页面知道没交上去时叫一下，玩家马上能再点；不叫也会在八秒后自己放开 */
    fail() { if (this._flow) this._flow.fail(); },
  },
});
