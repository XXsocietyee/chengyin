const { forget } = require('../../core/lifetime.js');
// run-points · 分点数：骰子碎成光，飞成心、闪电、星，各配一个数字；下面一根分三段的条，两个把手拨开三份。盖在 run-duel 上面，图形自己有一块二维画布。
const { createPoints } = require('./engine/flow.js');
const { dress } = require('./engine/dress.js'), { pics, hand } = require('./engine/dust.js');
const host = require('../run-open/engine/host.js');
const { screen } = require('../run-open/screen.js');
const { canvasClock } = require('../../core/clock.js'), { hold } = require('../run-open/engine/hold.js');
const { pickCanvas, sizeCanvas, freeCanvas, stillScale, pace } = require('../../core/canvas.js');
const base = require('../../core/base-behavior.js'), sky = require('./sky.js');
const LATE = 400;   // 画布这么久还没来，先用普通视图摆出图形
/* 每一格跟着画布自己的节拍走，比 16 毫秒的定时器稳；画布没了，还没跑的那一格换回定时器 */
function beat() {
  let cv = null; const live = new Map(); let n = 0;
  const arm = (id, f) => { const c = cv, go = () => { live.delete(id); f(); }; live.set(id, c ? { f, c, id: c.requestAnimationFrame(go) } : { f, id: setTimeout(go, 16) }); }, drop = q => (q.c ? q.c.cancelAnimationFrame(q.id) : clearTimeout(q.id));
  return { requestAnimationFrame(f) { arm(++n, f); return n; }, cancelAnimationFrame(id) { const q = live.get(id); if (q) { live.delete(id); drop(q); } }, use(c) { if (c && !c.requestAnimationFrame) c = null; if (c === cv) return; cv = c; [...live].forEach(([id, q]) => { drop(q); arm(id, q.f); }); } };
}
const small = (width, height) => wx.createOffscreenCanvas({ type: '2d', width, height });

/* 把手只画一次，存成一张图，以后只挪它。画不成就用普通视图那一份 */
const grab = d => { if (!d.shot) { try { const u = hand(small, d.grip, stillScale(44, 76)).toDataURL('image/png'); d.shot = /^data:image/.test(u) ? `background-image:url("${u}")` : d.hand; } catch (e) { d.shot = d.hand; } } return d.shot; };

// data：go hp sta luck：换掉默认的字
Component({
  options: { virtualHost: true },   // 层级和掷骰那层在同一处比：手机上组件外壳会自成一层
  behaviors: [base, sky.behavior],
  properties: host.extra,
  data: { vars: '', light: false, hand: '', arrows: ['', ''], pics: {}, digs: [], size: 52, back: false, on: false, top: 0, tall: 682, w: 342, parts: [], cols: [], knobs: [{ j: 0, x: 0 }, { j: 1, x: 0 }], grip: '', sky: false, sway: false, knobOn: false, ready: false, sent: false, gone: false, hot: false, grab: -1, go: '', dust: [], flat: false, away: false },
  observers: {
    'look, pal': function (look, pal) { const d = dress(look, pal); if (d.vars !== this.data.vars) this.setData({ vars: d.vars, light: d.light, hand: grab(d), arrows: d.arrows });
      if (this.data.flat) this._plain(); },
    'show, run, data, geo, look, pal, reduced, pet, petName': function () { this._sync(); },
  },
  lifetimes: {
    attached() {
      this._sky = sky.ok(this); if (this._sky) this.setData({ sky: true });
      this._pace = pace(() => { if (this._cv) this._k = sizeCanvas(this._cv, this._size.w, this._size.h); });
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
    detached() { if (this._flow) this._flow.free(); this._flow = null; if (this._clock) this._clock.free(); this._clock = null; clearTimeout(this._cutAt); this._drop(); },
  },
  pageLifetimes: {
    hide() { clearTimeout(this._late); if (this._cut) this._skyFree(); if (this._clock) this._clock.pause(); this.setData({ away: true }); },
    show() { if (this._clock) this._clock.resume(); this.setData({ away: false }); if (this.data.on && !this._cv) this._soon(); },
  },
  methods: {
    /* 每帧只送变了的那一两样；换步骤时整份送。字段一个个写出来，检查器才核对得到 */
    _ui(q) {
      const last = this._last = Object.assign(this._last || {}, q), g = this._flow && this._flow.grip, sent = this._sky ? () => this._skyPut() : undefined;
      /* 手里拿着的时候把手、数字归渲染层：拿起、放下各送一次，中间一次都不送 */
      if (g && g[0] >= 0) { if (q.cols || q.knobs) { this._owe = true; delete q.cols; delete q.knobs; } } else if (this._owe) { this._owe = false; q.cols = last.cols; q.knobs = last.knobs; }
      const k = Object.keys(q); if (!k.length) return; const only = (...a) => k.every(x => a.includes(x)), v = Object.assign({}, this.data, q);
      if (q.knobs) v.knobs = q.knobs.map((x, j) => ({ j, ...x }));   // 要有自己的 key：Skyline 不认 index，会不重画
      if (q.cols || q.knobs || q.grab !== undefined || !g) v.grip = this._sky || !g ? '' : this._grip().join();
      if (only('sway')) this.setData({ sway: v.sway });
      else if (only('cols')) this.setData({ cols: v.cols, grip: v.grip }, sent);
      else if (only('grab', 'hot', 'sway')) this.setData({ grab: v.grab, grip: v.grip, hot: v.hot, sway: v.sway }, sent);
      else if (only('dust')) this.setData({ dust: v.dust });
      else if (only('cols', 'knobs')) this.setData({ cols: v.cols, knobs: v.knobs, grip: v.grip }, sent);
      else this.setData({ back: v.back, on: v.on, top: v.top, tall: v.tall, w: v.w, size: v.size, digs: v.digs, cols: v.cols, knobs: v.knobs, grip: v.grip, sway: v.sway, knobOn: v.knobOn, ready: v.ready, sent: v.sent, gone: v.gone, hot: v.hot, grab: v.grab, go: v.go, dust: v.dust }, sent);
    },
    /* engine 给的那一串，中间插上这一条离屏幕左边多远 */
    _grip() { const g = this._flow.grip; return g ? g.slice(0, 6).concat(this._left(), g.slice(6)) : [-1, 0, 0, 0, 0, 0]; },
    _sync() { if (this._flow) this._flow.update(Object.assign(host.props(this.data, this._win), { light: dress(this.data.look, this.data.pal).light })); },
    /* 图形的画布。模拟器的 Skyline 查画布一直不回话：等一会儿先出普通视图，晚到了再换上来 */
    _canvas() {
      this._drop(); const mine = this._turn = (this._turn || 0) + 1;
      this._soon();
      pickCanvas(this, '.rp__cv').then(r => {
        if (mine !== this._turn) { if (r) freeCanvas(r.canvas); return; }
        clearTimeout(this._late); if (!r) { this._plain(); return; }
        this._cv = r.canvas; this._size = { w: r.w, h: r.h, top: this.data.top }; this._k = sizeCanvas(r.canvas, r.w, r.h); this._pen = r.canvas.getContext('2d');
        this._beat.use(r.canvas); this.setData({ flat: false }); if (this._flow) this._flow.repaint();
      });
    },
    _soon() { clearTimeout(this._late); this._late = setTimeout(() => { if (this.data.on && !this._cv) this._plain(); }, LATE); },
    _plain() { const d = this.data; this.setData({ flat: true, pics: pics(d.look || 'stardust', d.light) }); if (this._flow) this._flow.repaint(); },
    _paint(dust) {
      const c = this._pen, s = this._size;
      if (!c) {      // 没有画布：一样的大小、位置、动作，换成普通视图。手里拿着时过了线才送
        if (!this.data.flat) return; const g = this._flow && this._flow.grip, id = dust && g && g[0] >= 0 ? g.slice(0, 4).join() : ''; if (id && id === this._cutId) return; this._cutId = id;
        this.setData({ parts: dust ? dust.parts(!!id) : [] }); return;
      }
      if (dust && !dust.quiet) this._pace.frame(Date.now()); else this._pace.rest();      // 跟不上就降一档
      if (dust) this._dust = dust;
      if (dust) dust.draw(c, this._k, s.top, s.w, s.h, small, stillScale(64, 64)); else { c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, this._cv.width, this._cv.height); }
    },
    _drop() { forget(this); this._turn = (this._turn || 0) + 1; clearTimeout(this._late); if (this._beat) this._beat.use(null); freeCanvas(this._cv); if (this._dust) this._dust.free(); this._cv = this._pen = this._dust = null; },
    _left() { return (this._win.W - this.data.w) / 2; },
    _x(e) { const t = (e.touches && e.touches[0]) || (e.changedTouches && e.changedTouches[0]); return t ? t.clientX : this._left(); },
    /* 一次手指挪动：数字、格子归 engine；Skyline 再告诉 UI 线程一声 */
    _slide(x) { this._flow.move(x - this._left()); if (this._sky) this._skyPut(x, 1); },
    onDown(e) {
      if (!this._flow) return;
      const x = this._x(e); this._cut = false; clearTimeout(this._cutAt);
      if (this._sky) { this._solo = e.touches.length < 2; this._m = (this._m || 0) + sky.OLD; this._fx = x; }
      this._flow.down(x - this._left());
    },
    onMove(e) { if (!this._flow) return; if (this._sky) this._solo = e.touches.length < 2; this._slide(this._x(e)); },
    onUp(e) { if (!this._flow) return; if (this._sky && e && e.type === 'touchcancel') { this._skyCut(); return; } this._cut = false; clearTimeout(this._cutAt); this._flow.up(); },
    onAdjust(e) { if (this._flow) this._flow.adjust(Number(e.currentTarget.dataset.j), e.detail.value); },
    onAdd(e) { if (this._flow) this._flow.add(e.currentTarget.dataset.k); },
    onGo() { if (this._flow) this._flow.go(); },
    onHurry() { if (this._flow) this._flow.hurry(); },
    /** 页面知道没交上去时叫一下，玩家马上能再点；不叫也会在八秒后自己放开 */
    fail() { if (this._flow) this._flow.fail(); },
  },
});
