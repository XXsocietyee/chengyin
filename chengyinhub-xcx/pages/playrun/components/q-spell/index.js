// 选字。只做接线：画面和手都在 draw.js，状态在 model.js。接口见 ../q-shell/API.md
const { Clock } = require('../q-kit/clock.js');
const { toList } = require('../q-shell/contract.js');
const { pick, dead } = require('../q-kit/pick.js');
const { Play } = require('./draw.js');
const { letters } = require('./type.js');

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
  data: { webgl: true, box: '', canvas: '', tray: '', pad: '', ghost: null, tiles: [], gaps: [], locked: false, said: '', typed: '', keys: false, val: '', cursor: 0, up: '', box2: '' },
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
    hide() { this.onCancel(); this.onTileCancel(); if (this.data.keys) this.onKeysOff(); },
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
        pick(this, d.webgl ? '#gl' : '#flat').then((r) => {
          if (this.opening !== mine) return;
          this.opening = null;
          if (r) this.start(r.canvas, data, a, keep);
        }).catch(() => dead(this));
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
      this.setData({ typed: data.typed || '', val: play.model.text || '' });
      this.measure();
      const { B } = play.state();
      this.setData({ canvas: `left:${B.x}px;top:${B.y}px;width:${B.W}px;height:${B.H}px;` });
      play.apply(this.data.phase, this.data.receipt);
    },
    close() {
      this.opening = null;
      this.key = '';
      if (this.play) this.play.free();
      this.play = null;
      if (this.data.keys) this.setData({ keys: false, up: '' });
      this.high = 0;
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
        keys: (k) => this.openKeys(k),
        fire: (name, detail) => { if (this.live) this.triggerEvent(name, detail); },
      };
    },
    demo() { if (this.play) this.play.demo(); },
    skip() { if (this.play) this.play.skip(); },

    pt(e) { const t = spot(e), o = this.at || { left: 0, top: 0 }; return [t.clientX - o.left, t.clientY - o.top + (this.high || 0)]; },
    // ---------- 键盘 ----------
    // 打字的时候不把字写回输入框、也不重画别的：安卓上会把键盘收掉（真机 1219）
    openKeys(k) {
      const { model } = this.play, t = model.text, at = model.typed === 'text' ? t.length : Array.from(t).slice(0, k).join('').length;
      this.setData({ val: t, cursor: at, keys: true });
    },
    onKeys() { if (!this.play || this.play.model.typed === '') return; this.picking = false; if (!this.data.keys) this.setData({ keys: true }); this.play.keys(true); this.triggerEvent('busy', { on: true }); },
    onType(e) { this.raw = String((e.detail || {}).value || ''); if (this.play && !this.picking) this.play.type(this.raw); },
    // 输入法还在选字：先不往匾上落
    onPick() { this.picking = true; },
    onPicked(e) { this.picking = false; const v = (e.detail || {}).value; if (v != null) this.onType(e); else if (this.play && this.raw != null) this.play.type(this.raw); },
    onKeysOff(e) {
      const { play } = this, v = e && e.detail && e.detail.value;
      this.picking = false; this.high = 0;
      if (!play) { this.setData({ keys: false, up: '' }); return; }
      if (v != null) this.raw = String(v);
      if (this.raw != null && this.raw !== play.model.text) play.type(this.raw);
      const was = play.model.text;
      play.keys(false);
      this.raw = null;
      // 打多了的收走：先写回原样再写短的，不然值没变，输入框不认
      this.setData({ keys: false, up: '', val: was }, () => { if (play.model.text !== was) this.setData({ val: play.model.text }); });
      this.triggerEvent('busy', { on: false });
    },
    onKeysHigh(e) {
      const h = Number((e.detail || {}).height) || 0, { play } = this;
      if (!play) return;
      const { B } = play.state(), D = B.RW / B.W, foot = B.y + Math.max(B.py + B.ph, B.sheet[1] + B.sheet[3]) / D + 10, free = this.data.area.h - h;
      this.high = h ? Math.max(0, Math.round(foot - free)) : 0;
      this.setData({ up: this.high ? `transform:translateY(-${this.high}px);` : '' });
    },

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
