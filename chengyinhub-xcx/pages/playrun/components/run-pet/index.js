/* 宠物本体：故事角落（corner）和做题（quiz）。接口见同目录 API.md，行为在 core.js，这里只管画布、setData 和手指。 */
const { createPet, BOX, TALL } = require('./core.js');
const { createSheets } = require('./sheets.js');
const { paint, shade } = require('./painter.js');
const { tint, free } = require('./tint.js');
const { canvasClock } = require('../../core/clock.js');
const { sizeCanvas, freeCanvas } = require('../../core/canvas.js');
const base = require('../../core/base-behavior.js');
const { idOf, sizeOf } = require('./pets.js');
const { petOf } = require('../../core/pet.js');
const { petArt } = require('../../skins/assets-manifest.js');
const NO = () => Promise.resolve(false);

Component({
  behaviors: [base],
  properties: { mode: { type: String, value: 'corner' } },
  data: { line: '', lines: [], say: '', tail: 'r', tap: false, nudge: '', move: '', tucked: false, name: '' },
  observers: {
    'show, pet, mode': function () { if (this._on) this._build(); },
    reduced(v) { if (this._core) { this._core.setReduced(v); this._run(); } }
  },
  lifetimes: { attached() { this._on = true; this._build(); }, detached() { this._on = false; this._drop(); } },
  pageLifetimes: {
    show() { this._hid = false; if (this._core && !this._stopped) this._run(); }, hide() { this._hid = true; this._halt(); if (this._core) this._core.pause(); },
    resize() { this._measure(); }
  },
  methods: {
    _build() {
      const d = this.data, key = d.show ? [d.pet, d.mode].join() : ''; if (key === this._key) return;
      this._drop(); this._key = key; if (!key) return;
      this.setData({ name: petOf(d.pet).name }); const win = wx.getWindowInfo(); this._dpr = Math.min(win.pixelRatio || 2, 2);
      this._core = createPet({ base: () => (this._clk ? this._clk.now() : 0),
        make: (width, height) => wx.createOffscreenCanvas({ type: '2d', width, height }), W: win.windowWidth, H: win.windowHeight, pet: idOf(d.pet), mode: d.mode, reduced: d.reduced, data: d.data,
        sheets: clock => createSheets({ clock, resolve: (pet, name, tier) => petArt(pet, name, tier).url, pet: idOf(d.pet), tier: 'small', loader: () => this._cv.createImage() }),
        onView: v => this._show(v), emit: (n, e) => (n === 'act' ? this.fireAct(e.type) : n === 'feel' ? this.fireFeel(e.name) : this.fireDone(e))
      });
      wx.nextTick(() => this._measure());
    },
    _show(p) {
      const d = this.data, v = { move: d.move, tucked: d.tucked, line: d.line, lines: d.lines, say: d.say, tail: d.tail, tap: d.tap, nudge: d.nudge, ...p };
      this.setData({ move: v.move, tucked: v.tucked, line: v.line, lines: v.lines, say: v.say, tail: v.tail, tap: v.tap, nudge: v.nudge });
    },
    _drop() { this._halt(); if (this._core) this._core.stop(); if (this._clk) this._clk.free(); freeCanvas(this._cv); free(); this._core = this._cv = this._ctx = this._clk = this._card = null; this._key = ''; this._stopped = false; },
    _measure() {
      const core = this._core; if (!core) return;
      this.createSelectorQuery().select('.rp').boundingClientRect().select('.rp__cv').node().exec(r => {
        if (core !== this._core) return; if (r[0] && r[0].width && r[0].height) core.resize(r[0].width, r[0].height);
        const cv = r[1] && r[1].node; if (!cv || this._cv) return;
        this._k = sizeCanvas(cv, BOX.w, BOX.h, this._dpr); this._clk = canvasClock(cv); this._cv = cv; this._ctx = cv.getContext('2d'); this._last = ''; this._paper(); this._run();
      });
    },
    /* 头顶那张纸（故事角落）：到了才画，换得快也只留最后一张 */
    _paper() {
      const src = this._src; this._card = null; this._last = ''; if (!src || !this._cv) return;
      const im = this._cv.createImage(); im.onload = () => { if (this._src === src && im.width) { this._card = im; this._last = ''; } }; im.src = src;
    },
    _pin(c, hop) {
      const im = this._card; if (!im || this.data.mode !== 'corner') return; const z = 44 / Math.max(im.width, im.height), w = im.width * z, h = im.height * z;
      c.save(); c.translate(BOX.x, BOX.y - (sizeOf(this.data.pet).top + hop) * TALL - 30); c.rotate(-5 * Math.PI / 180); c.drawImage(im, -w / 2, -h / 2, w, h); c.restore();
    },
    /* ---- 每帧 ---- */
    _run() {
      if (!this._core || !this._cv || this._hid || this._stopped) return; this._core.resume(); if (this._raf) return;
      const clk = this._clk, tick = () => { this._raf = clk.raf(tick); this._frame(); }; this._raf = clk.raf(tick);
    },
    _halt() { if (this._raf && this._clk) this._clk.caf(this._raf); this._raf = 0; },
    _frame() {
      const core = this._core, f = core.step(); if (core !== this._core || f.key === this._last) return;
      /* 图刚被放掉、还没取回来：留着上一帧，不闪空 */
      if (f.st.name && !core.sheets.get(f.st.name)) return; this._last = f.key;
      const c = this._ctx, k = this._k, t = f.tint, dye = t.dark || t.rim, at = { x: BOX.x, y: BOX.y, tall: TALL }; c.setTransform(k, 0, 0, k, 0, 0); c.clearRect(0, 0, BOX.w, BOX.h); this._pin(c, f.body.hop);
      paint(c, f.st, core.sheets, at, { ...f.body, shadow: dye ? 0 : 1 }); if (!dye || !f.st.name) return;
      tint(c, { cv: this._cv, w: BOX.w, h: BOX.h, k, ...at }, t, (w, h) => wx.createOffscreenCanvas({ type: '2d', width: w, height: h }));
      c.globalCompositeOperation = 'destination-over'; shade(c, at, f.body.hop, 1); c.globalCompositeOperation = 'source-over';
    },
    _call(name, a) { const c = this._core; if (!c) return undefined; if (this._stopped) { this._stopped = false; this._run(); } return c[name](...a); },
    /* ---- 手指 ---- */
    onTap() { if (!this._swiped) this._call('tap', []); },
    onDown(e) { this._sx = e.touches[0].clientX; this._swiped = false; },
    onUp(e) { const t = e.changedTouches[0], d = t.clientX - this._sx; if (this.data.mode === 'corner' && Math.abs(d) > 26) { this._swiped = true; this._call('tuck', [d > 0]); } },
    onFold() { this.fireFeel('press'); this._call('tuck', [true]); },
    onSay() { this._call('bubble', []); },
    /* ---- 接口 ---- */
    carry(src) { if ((src || '') === (this._src || '')) return; this._src = src || ''; this._paper(); },
    act(...a) { this._call('act', a); }, pose(...a) { this._call('pose', a); }, hop(...a) { this._call('hop', a); }, squash(...a) { this._call('squash', a); }, lean(...a) { this._call('lean', a); },
    put(...a) { this._call('put', a); }, shade(...a) { this._call('shade', a); },
    say(...a) { this._call('say', a); }, hush() { this._call('hush', []); }, tuck(...a) { this._call('tuck', a); }, gone() { this._call('gone', []); },
    to(...a) { return this._call('to', a) || NO(); }, enter(...a) { return this._call('enter', a) || NO(); }, leave(...a) { return this._call('leave', a) || NO(); },
    good(...a) { return this._call('good', a) || NO(); }, bad(...a) { return this._call('bad', a) || NO(); },
    at() { return this._core ? this._core.at() : { x: 0, near: 1 }; }, box() { return this._core ? this._core.box() : { x: 0, top: 0, bottom: 0, w: 0, h: 0 }; },
    stop() { if (!this._core) return; this._stopped = true; this._halt(); this._core.stop(); }
  }
});
