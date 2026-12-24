/* 一块真材质的地方，铺满父容器。图是一层层 <image>，不进画布：系统在别的线程解图、按屏幕真实像素贴，镜头动只改位移，不重画。
   先是包里那张小的；三层都解好、台上也没有东西在动，才用 0.4 秒换上。没来就一直是小的那张。 */
const { setOf, hasStory, tiny, fit, boxes, drift, layers, story } = require('./scene.js');
const CALM = 500, LOOK = 120, LAY = 600, MOST = 2000, n2 = n => Math.round(n * 100) / 100;
Component({
  properties: {
    look: { type: String, value: 'survival' }, pal: { type: String, value: 'default' }, reduced: { type: Boolean, value: false },
    part: { type: String, value: 'layers' },   // layers 三层；story 压暗的那一张
    mode: { type: String, value: 'duel' },     // 哪一种镜头，同 run-ground 的 mode，地平线跟着它
    dim: { type: Number, value: 0 }            // 再压暗几分，0～1
  },
  data: { cam: '', small: '', box: '', cap: '', list: [], moves: ['', '', ''], on: false },
  observers: { 'look, pal, part': function () { if (this._on) this._open(); }, mode() { if (this._on && this._set) this._shift(); } },
  lifetimes: { attached() { this._on = true; this._still = 0; this._open(); }, detached() { this._on = false; this._shut(); } },
  pageLifetimes: { resize() { if (this._on && this._set) this._place(); } },
  methods: {
    _shut() { this._turn = (this._turn || 0) + 1; clearTimeout(this._t); this._src = null; this._got = 0; },
    _open() {
      this._shut(); const { look, pal, part } = this.data, turn = this._turn, t0 = this._t0 = Date.now(), set = this._set = setOf(look, pal);
      if (!set) { this.setData({ small: '', list: [], on: false }); return; }
      this._eye = null; this._place({ small: tiny(look, pal, part === 'story' && hasStory(look, pal)), on: false });
      (part === 'story' ? story(look, pal).then(p => p && [p]) : layers(look, pal)).then(a => { if (a && turn === this._turn) this._calm(turn, () => { this._src = a; this._place(); }, t0 + LAY); });
    },
    /* 台上静了半秒才做：解图、换图都不许赶在骰子滚着的时候 */
    _calm(turn, f, till) { if (turn !== this._turn) return; const now = Date.now(); if (now - this._still >= CALM || now >= till) { f(); return; } this._t = setTimeout(() => this._calm(turn, f, till), LOOK); },   // 一直在动也有个头，从进来那一下算起：摆图最多等 LAY，换上最多等 MOST。两道各等各的会加到四五秒
    _place(more) {
      const win = wx.getWindowInfo(), f = this._f = fit(win.windowWidth, win.windowHeight, this.data.mode), css = b => `left:${n2(b.x)}px;top:${n2(b.y)}px;width:${n2(b.w)}px;height:${n2(b.h)}px`, all = { x: f.x, y: f.y, w: 1400 * f.z, h: 3100 * f.z }, one = this.data.part === 'story', bs = boxes(this._set, f), src = this._src;
      const at = b => `transform-origin:${n2(f.cx - b.x)}px ${n2(f.hor - b.y)}px`;
      this.setData({ cam: '', box: css(all), cap: css({ x: f.x, y: bs[0].y - bs[0].h + 1, w: bs[0].w, h: bs[0].h }), list: !src ? [] : one ? [{ i: 0, src: src[0], css: css(all) }] : src.map((s, i) => ({ i, src: s, css: css(bs[i]) + ';' + at(bs[i]) })), moves: ['', '', ''], small: more ? more.small : this.data.small, on: more ? more.on : this.data.on });
    },
    /* 换镜头：摆好的图不动，整块绕原来的灭点挪过去、放大，和 run-ground/scene.js 的宠物同一条曲线、同一段时间 */
    _shift() { const win = wx.getWindowInfo(), f = this._f, g = fit(win.windowWidth, win.windowHeight, this.data.mode), y = n2(g.hor - f.hor), k = Math.round(g.z / f.z * 1e4) / 1e4, cam = y || k !== 1 ? `transform-origin:${n2(f.cx)}px ${n2(f.hor)}px;transform:translateY(${y}px) scale(${k})` : this.data.cam ? `transform-origin:${n2(f.cx)}px ${n2(f.hor)}px;transform:translateY(0) scale(1)` : ''; if (cam !== this.data.cam) { this.busy(); this.setData({ cam }); } },
    onLoad() { const turn = this._turn; if (!this._src || ++this._got !== this._src.length) return; this._calm(turn, () => { this.setData({ on: true }); this.triggerEvent('ready', { src: this._src }); }, this._t0 + MOST); },
    /* 台上有东西在动：先别换图 */
    busy() { this._still = Date.now(); },
    /** 镜头往前压了多少、往旁边挪了多少（地面单位） */
    gaze(q) {
      if (!this._set || this.data.part === 'story' || this.data.reduced) return; const e = this._eye || { dz: 0, dx: 0 };
      if (Math.abs(q.dz - e.dz) > .02 || Math.abs(q.dx - e.dx) > .06) { this._eye = { dz: q.dz, dx: q.dx }; this.busy(); }   // 每帧都会来问一次：真挪了才算在动
      if (!this._src) return;
      const moves = this._set.layers.map((l, i) => { const m = drift(this._set, i, this._f, q), x = n2(m.x), k = Math.round(m.k * 1e4) / 1e4; return x || k !== 1 ? `transform:translateX(${x}px) scale(${k})` : ''; });
      if (moves.join() !== this.data.moves.join()) this.setData({ moves });
    }
  }
});
