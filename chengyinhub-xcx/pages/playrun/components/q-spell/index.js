// 选字。只做接线：画面和手都在 draw.js，状态在 model.js。接口见 ../q-shell/API.md
const { Clock } = require('../q-kit/clock.js');
const { toList } = require('../q-shell/contract.js');
const { pickCanvas } = require('../../core/canvas.js');
const { Play } = require('./draw.js');

const norm = (d) => (d ? Object.assign({}, d, { slots: toList(d.slots), pool: toList(d.pool) }) : null);
const spot = (e) => (e.touches && e.touches[0]) || (e.changedTouches && e.changedTouches[0]) || { clientX: 0, clientY: 0 };

Component({
  properties: {
    show: { type: Boolean, value: false },
    look: { type: String, value: 'stardust' },
    pal: { type: String, value: 'default' },
    pet: { type: String, value: 'peng' },
    reduced: { type: Boolean, value: false },
    data: { type: null, value: null },
    phase: { type: String, value: 'play' },
    receipt: { type: null, value: null },
    area: { type: null, value: null },
  },
  data: { webgl: true, box: '', canvas: '', tray: '', shake: '', pad: '', ghost: null, tiles: [], gaps: [], locked: false, said: '' },
  observers: {
    'show, look, pal, reduced, area, data': function () { this.open(); },
    'phase, receipt': function (phase, receipt) { if (this.play) this.play.apply(phase, receipt); },
  },
  lifetimes: {
    ready() { this.live = true; this.open(); },
    detached() { this.live = false; this.close(); },
  },
  pageLifetimes: {
    // 切出去：松手。画面停在原样，回来接着摸
    hide() { this.onCancel(); this.onTileCancel(); },
  },
  methods: {
    open() {
      const d = this.data, a = d.area, data = norm(d.data);
      if (!this.live) return;
      if (!d.show || !data || !data.slots.length || !a || !a.w) { this.close(); return; }
      const key = [d.look, d.pal, d.reduced, a.w, a.h, a.top, a.bottom, d.webgl].join();
      if (this.play && key === this.key && this.play.sync(data)) return;
      if (this.key === key && this.opening && JSON.stringify(data) === this.asked) return;
      const keep = !this.play && this.opening && this.asked === JSON.stringify(data) ? this.keep : this.play && this.play.model.same(data) ? this.play.snapshot() : null;
      this.close();
      this.key = key;
      this.asked = JSON.stringify(data);
      this.keep = keep;
      const mine = (this.opening = {});
      this.setData({ box: `width:${a.w}px;height:${a.h}px;`, said: '' }, () => {
        pickCanvas(this, d.webgl ? '#gl' : '#flat').then((r) => {
          if (this.opening !== mine) return;
          this.opening = null;
          if (r) this.start(r.canvas, data, a, keep);
        });
        this.measure();
      });
    },
    measure() {
      this.createSelectorQuery().select('.qs').boundingClientRect((r) => { this.at = r || { left: 0, top: 0 }; }).exec();
    },
    start(canvas, data, area, keep) {
      const d = this.data;
      let play = null;
      try {
        play = Play({ canvas, webgl: d.webgl, data, area, keep, look: d.look, pal: d.pal, reduced: d.reduced, clock: Clock({ canvas, reduced: d.reduced }), out: this.outlet() });
      } catch (e) {
        if (!d.webgl) throw e;
      }
      // 拿不到 webgl、着色器没编过：换成二维画布再来一次，题照样能做完
      if (!play || !play.ok) {
        if (play) play.free();
        if (d.webgl) this.setData({ webgl: false }, () => this.open());
        return;
      }
      this.play = play;
      this.measure();
      this.canvas = canvas;
      const { B } = play.state();
      this.setData({ canvas: `left:${B.x}px;top:${B.y}px;width:${B.W}px;height:${B.H}px;` });
      play.apply(this.data.phase, this.data.receipt);
    },
    close() {
      this.opening = null;
      this.key = '';
      if (this.play) this.play.free();
      this.play = null;
      this.canvas = null;
    },
    // 一帧里的几次改动合成一次 setData
    outlet() {
      let patch = null;
      return {
        set: (p) => {
          if (patch) { Object.assign(patch, p); return; }
          patch = Object.assign({}, p);
          Promise.resolve().then(() => { const q = patch; patch = null; if (this.live) this.setData(q); });
        },
        fire: (name, detail) => { if (this.live) this.triggerEvent(name, detail); },
        snap: (r) => new Promise((resolve) => {
          wx.canvasToTempFilePath({ canvas: this.canvas, x: r.x / r.D, y: r.y / r.D, width: r.w / r.D, height: r.h / r.D, destWidth: r.w, destHeight: r.h, fileType: 'png', success: (q) => resolve(q.tempFilePath), fail: () => resolve('') }, this);
        }),
      };
    },
    demo() { if (this.play) this.play.demo(); },
    skip() { if (this.play) this.play.skip(); },

    pt(e) { const t = spot(e), o = this.at || { left: 0, top: 0 }; return [t.clientX - o.left, t.clientY - o.top]; },
    onDown(e) { if (!this.play) return; if (e.touches && e.touches.length > 1) { this.play.board.cancel(); return; } this.play.board.down(...this.pt(e)); },
    onMove(e) { if (this.play) this.play.board.move(...this.pt(e)); },
    onUp() { this.handled = Date.now(); if (this.play) this.play.board.up(); },
    onCancel() { if (this.play) this.play.board.cancel(); },
    // 读屏双击只来 tap，没有触摸；手指点的已经在 onUp 里做过
    onGap(e) { if (this.play && Date.now() - (this.handled || 0) > 500) this.play.tapGap(e.currentTarget.dataset.k); },
    onTileDown(e) { if (this.play) this.play.tiles.down(e.currentTarget.dataset.k, ...this.pt(e)); },
    onTileMove(e) { if (this.play) this.play.tiles.move(...this.pt(e)); },
    onTileUp(e) { this.handled = Date.now(); if (this.play) this.play.tiles.up(...this.pt(e)); },
    onTileCancel() { if (this.play) this.play.tiles.cancel(); },
    onTile(e) { if (this.play && Date.now() - (this.handled || 0) > 500) this.play.tiles.tap(e.currentTarget.dataset.k); },
  },
});
