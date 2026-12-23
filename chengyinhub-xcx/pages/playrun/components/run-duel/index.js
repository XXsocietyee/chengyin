/* run-duel 较量：掷骰画面里唯一一块 WebGL 画布和它的场景归这里。
   演什么由 engine/flow.js 说了算，怎么演在 engine/stage.js；这个文件只管画布、手指、属性和事件。
   自己不发请求、不掷点数、不算输赢。kind（first | mid | end）、from、icons、clue 从 data 来。 */
'use strict';
const parts = require('./parts.js');
const { createStage } = require('./engine/stage.js');
const { art } = require('./engine/art.js');
const { tint, readable } = require('./engine/tint.js');
const { nameOf } = require('./engine/pets.js');
const SLOT = { first: 'start', mid: 'mid', end: 'end' };

Component({
  options: { virtualHost: true },
  properties: {
    show: { type: Boolean, value: false }, look: { type: String, value: 'stardust' }, pal: { type: String, value: 'default' }, reduced: { type: Boolean, value: false },
    run: { type: Object, value: null }, result: { type: Object, value: null }, data: { type: Object, value: null }, pet: { type: String, value: 'peng' }, petName: { type: String, value: '' }
  },
  data: { live: false, out: false, flat: false, row: [], lead: [], trails: [], stars: [], askStars: [], names: { hp: '一颗心', deed: '一起做成的事', clue: '线索', side: '支线' }, art: {}, safe: 0, leapAt: -1 },
  observers: {
    show(v) { v ? this._open() : this._leave(); },
    run(v) { if (!this._s) { if (this.properties.show) this._open(); } else if (v) this._s.flow.receive(v); },
    result(v) { if (v && this._s) this._s.flow.receive(v); }
  },
  lifetimes: { attached() { this._timers = []; if (this.properties.show) this._open(); }, detached() { this._free(); } },
  pageLifetimes: { hide() { if (this._s) this._s.stop(); }, show() { if (this._s) this._s.start(); } },
  methods: {
    _open() {
      const p = this.properties, run = p.run; if (this._s || this._opening || !run) return;
      const d = p.data || {}, kind = SLOT[d.kind] ? d.kind : run.phase === 'START' || run.phase === 'POINTS' ? 'first' : run.canRoll === 'end' || (run.end && !run.end.final) ? 'end' : 'mid';
      if (run.enabled === false) { this.triggerEvent('done', { kind, off: true }); return; }
      this._opening = true; this._token = (this._token || 0) + 1; const token = this._token, s = tint(p.look, p.pal), win = wx.getWindowInfo(), sa = win.safeArea, safe = sa ? Math.max(0, win.screenHeight - sa.bottom) : 0;
      const names = { ink: s.ink, bg: s.bg, popc: s.popc, acc: s.acc, dn: readable(s.d2, s.dn), warm: readable(s.d2, '#ff9c4a') === '#ff9c4a' ? '#ff9c4a' : '#c2500a', dyn: s.dyn, dxn: s.dxn };
      this.setData({ live: true, out: false, flat: !!this._noGl, safe, art: art(p.look, s), ink: Object.keys(names).map(k => `--${k}:${names[k]}`).join(';'), clue: run.clue || '', who: nameOf(p.pet, p.petName), need: run.need ? run.need[SLOT[kind]] : '', row: [], lead: [], trails: [], stars: [], ask: 0, askStars: [], askHint: '', hand: false, sr: false, dotOn: false, bubOn: false, bubText: '', leapAt: -1, rowCls: '' }, () => {
        const q = this.createSelectorQuery(); q.select('.dz').boundingClientRect(); q.select('#dz').fields({ node: true });
        q.exec(r => { if (token !== this._token || !this._opening) return; this._start(kind, d, run, r[0] || { left: 0, top: 0, width: win.windowWidth, height: win.windowHeight }, r[1] && r[1].node, win, safe); });
      });
    },
    _start(kind, d, run, box, canvas, win, safe) {
      const p = this.properties; this._box = box;
      const gl = canvas && !this._noGl && canvas.getContext('webgl', { alpha: true, antialias: true, depth: true, premultipliedAlpha: true });
      if (!gl) canvas = null;
      const clock = { now: () => Date.now(), raf: f => (canvas ? canvas.requestAnimationFrame(f) : this._later(f, 16)), caf: id => (canvas ? canvas.cancelAnimationFrame(id) : this._drop(id)) };
      const icons = d.icons || {}, pic = this.data.art;
      const stage = this._s = createStage({
        parts, canvas, clock, kind, run, look: p.look, pal: p.pal, reduced: p.reduced, from: d.from || null, W: box.width, H: box.height, safe, dpr: Math.min(win.pixelRatio || 2, 2), pet: this.selectComponent('#pet'),
        canvas2d: (w, h) => wx.createOffscreenCanvas({ type: '2d', width: w, height: h }),
        icons: b => (b.k === 'hp' ? pic.heart : b.k === 'deed' ? (icons.deed && icons.deed[b.stop]) || pic.paw : icons[b.k] || (b.k === 'clue' && run.clue ? '' : pic.paw)),
        set: q => { ['flatA', 'flatB'].forEach(k => { if (q[k] !== undefined) q[k] = this._flat(q[k]); }); this.setData(q); },
        act: (type, payload) => this.triggerEvent('act', { type, payload }), feel: name => this.triggerEvent('feel', { name }), flat: () => { this._noGl = true; this.setData({ flat: true }); },
        done: r => { this.triggerEvent('done', r); if (r.off || r.blocked || r.kind !== 'first') this._leave(); }
      });
      this._opening = false; if (!stage.scene.gl && !this.data.flat) this.setData({ flat: true });
      if (p.run !== run && p.run) stage.flow.receive(p.run);
      stage.open(); if (this._s === stage) stage.start();
    },
    _flat(v) { if (!v) return { on: false }; const [cls, num, s] = v.split('|'); return { on: true, cls, num, s, pic: cls === 'warm' || !cls ? 'n' : cls }; },
    /* 收场：路上那颗先飞回去，整屏淡掉，然后什么都不留 */
    _leave() {
      this._opening = false; const s = this._s; if (!s) { if (this.data.live && !this.data.out) this.setData({ live: false }); return; }
      if (this._out) return; this._out = true; this.setData({ out: true }); s.leave(() => {}); this._later(() => this._free(), 460);
    },
    _free() { this._opening = false; this._token = (this._token || 0) + 1; (this._timers || []).splice(0).forEach(clearTimeout); const s = this._s; this._s = null; this._out = false; if (s) { s.free(); if (this.data.live) this.setData({ live: false, out: false }); } },
    _later(f, ms) { const id = setTimeout(() => { this._drop(id); f(); }, ms); this._timers.push(id); return id; },
    _drop(id) { clearTimeout(id); const i = this._timers.indexOf(id); if (i >= 0) this._timers.splice(i, 1); },

    _at(e) { const t = (e.touches && e.touches[0]) || (e.changedTouches && e.changedTouches[0]) || {}; return { x: t.clientX - this._box.left, y: t.clientY - this._box.top }; },
    onDown(e) { if (this._s && !this._out) this._s.hand.down(this._at(e)); }, onMove(e) { if (this._s) this._s.hand.move(this._at(e)); },
    onUp() { if (this._s) this._s.hand.up(false); }, onCancel() { if (this._s) this._s.hand.up(true); },
    onCast() { if (this._s) this._s.flow.cast(); }, onAgain() { if (this._s) this._s.flow.again(); }, onAccept() { if (this._s) this._s.flow.accept(); },

    /* 给盖在上面的组件用 */
    geo() { return this._s ? this._s.geo() : null; },
    cue(who, what, args) { return this._s ? this._s.cue(who, what, args) : undefined; },
    /* 没拿到回执：断网、DR_CONFLICT、别的错误码。也可以把 {errorCode} 放进 result */
    fail(code) { if (this._s) this._s.flow.fail(code || 'NET'); }
  }
});
