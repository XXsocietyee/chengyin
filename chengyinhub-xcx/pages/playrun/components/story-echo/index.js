const base = require('../../core/base-behavior.js');
const { skin } = require('../../skins/index.js');
const dot = require('./dot.js');
const ink = require('./ink.js');
const model = require('./model.js');
const press = require('./press.js');

const { pending, invalidate, beats, afterFrames } = require('../../core/lifetime.js');
Component({
  behaviors: [base],
  properties: {
    run: { type: null, value: null },
    font: { type: String, value: '' },   // 手写字体名；页面确认字体装好了再传，没装好传空
    data: { type: null, value: null },
  },
  data: { m: null, lk: 'stardust', pl: 'default', rows: [], dot: '', bare: false, busy: false, primed: false, noPic: false },
  observers: {
    'show, look, pal, font, data': function () { this._sync(); },
  },
  lifetimes: {
    ready() { this._up = true; this._sync(); },
    detached() { this._up = false; this._turn = (this._turn || 0) + 1; this._free(); },
  },
  methods: {
    /** 行首圆记号此刻在屏上的位置，题里的成品图收进它 */
    spot(cb) { this.createSelectorQuery().select('.ec__m').boundingClientRect((r) => cb(r && r.width > 0 ? r : null)).exec(); },
    _sync() {
      if (!this._up) return;
      const p = this.properties;
      if (!p.show) { this._sig = ''; this._turn = (this._turn || 0) + 1; this._free(); this.setData({ m: null, rows: [], dot: '', busy: false }); return; }
      const m = model.view(p.data), lk = model.lookOf(p.look), pal = model.palOf(p.pal);
      const sig = JSON.stringify([Object.assign({}, m, { misses: null, clean: null }), lk, pal, p.font]), o = { look: lk, pal };
      if (sig === this._sig) {   // 只是记号变了（又走完一站）：字不重画，不闪
        if (model.dotKey(m, o) !== model.dotKey(this.data.m, o)) { this.setData({ m }); this._mark(m, o, this._turn); }
        return;
      }
      this._sig = sig;
      const turn = this._turn = (this._turn || 0) + 1;
      this._free();
      const rows = m.said.map((s, k) => ({ k, text: s.text, after: (s.after || []).map((t, i) => ({ k: i, t })), h: Math.round(Math.max(1, s.lines.length) * s.fs * 1.42), img: '', w: 0, ih: 0 }));
      const face = press.get(model.dotKey(m, o));   // 画过的一出来就是它；没画过先空着，画不出来才是素圆
      this.setData({ m, lk, pl: pal, rows, dot: face ? face.src : '', bare: false, busy: false, noPic: false }, () => {
        if (!this._up || this._turn !== turn) return;
        this._mark(m, { look: lk, pal }, turn);
        if (!m.said.length) { this._done(m); return; }
        this._write(m, { look: lk, pal, font: p.font }, turn);
      });
    },
    /* 圈过的那张取不到：不出框，别的照旧 */
    lostPic() { this.setData({ noPic: true }); },
    /* 行首那个圆记号。没画好以前空着，画不出来是一个素圆 */
    _mark(m, o, turn) {
      const key = this._face = model.dotKey(m, o), alive = () => this._up && this._turn === turn && this._face === key, hit = press.get(key);
      if (hit) { this.setData({ dot: hit.src }); return; }
      press.turn(() => (alive() ? this._shot({ w: dot.SIZE, h: dot.SIZE, k: this._dpr() }, (g, k) => {
        g.setTransform(k, 0, 0, k, (dot.SIZE / 2) * k, (dot.SIZE / 2) * k);
        dot.paint(g, { look: o.look, ink: skin(o.look, o.pal).ink, misses: m.misses, clean: m.clean, scale: k });
      }) : null)).then((v) => {
        if (v) press.put(key, v);
        if (!alive()) { if (this._turn === turn) this._free(); return; }
        this._free();
        if (v) this.setData({ busy: false, dot: v.src, bare: false }); else this.setData({ busy: false, bare: true });
      });
    },
    /* 一句一句画。换了主题或离开了，手上这句画完就停 */
    _write(m, o, turn) {
      const alive = () => this._up && this._turn === turn;
      this._box('.ec__w').then((r) => {
        const opt = Object.assign({ width: Math.max(120, (r && r.width) || 317) }, o);
        const next = (i) => {
          if (!alive()) return;
          if (i >= m.said.length) { this._done(m); return; }
          const s = m.said[i], key = model.inkKey(s, opt), hit = press.get(key);
          if (hit) { this._place(i, hit); next(i + 1); return; }
          press.turn(() => (alive() ? this._draw(i, s, opt) : null)).then((v) => {
            if (v) press.put(key, v);
            if (!alive()) return;
            if (v) this._place(i, v); else { this._free(); this.setData({ busy: false }); }
            next(i + 1);
          });
        };
        next(0);
      });
    },
    _place(i, v) { this._free(); this.setData({ busy: false, ['rows[' + i + '].img']: v.src, ['rows[' + i + '].w']: v.w, ['rows[' + i + '].ih']: v.h, ['rows[' + i + '].h']: v.h - ink.PAD * 2 }); },
    _dpr() { const w = (wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()) || {}; return Math.max(1, Math.min(Number(w.pixelRatio) || 2, 3)); },
    /* 临时放一张画布，画完存成图。z = { w, h, k 放大几倍 } */
    _shot(z, paint) {
      if (this._retiring) { this._retiring(); this._retiring = null; }
      return new Promise((ok) => {
        const turn = this._turn;
        const draw = pending(this, res => {
          const cv = res && res[0] && res[0].node;
          if (!cv || !this._up || turn !== this._turn) return ok(null);
          this._cv = cv;
          const finish = pending(this, r => ok(r && r.tempFilePath ? { src: r.tempFilePath, w: z.w, h: z.h } : null));
          try {
            const g = cv.getContext('2d');
            if (typeof z === 'function') z = z(g);
            cv.width = Math.floor(z.w * z.k); cv.height = Math.floor(z.h * z.k);
            paint(g, z.k);
            wx.canvasToTempFilePath({ canvas: cv, fileType: 'png', success: finish, fail: finish }, this);
          } catch (_) { finish(); }
        });
        this.setData({ busy: true, primed: true }, () => {
          if (this._up && turn === this._turn) this.createSelectorQuery().select('.ec__cv').fields({ node: true }).exec(draw);
          else draw();
        });
      });
    },
    _draw(i, s, o) {
      let l = null;
      return this._shot((g) => { l = ink.layout(ink.measurer(g, o.font, o.look), s, { fs: s.fs, width: o.width, slack: o.width * 0.06 }); return model.sizeOf(l, this._dpr()); }, (g, k) => {
        g.setTransform(k, 0, 0, k, ink.PAD * k, ink.PAD * k);
        const off = typeof wx.createOffscreenCanvas === 'function' ? (w, h) => wx.createOffscreenCanvas({ type: '2d', width: w, height: h }) : null;
        ink.paint(g, l, { look: o.look, pal: o.pal, font: o.font, p: 1, own: true, off, scale: k });
      });
    },
    _box(sel) { return new Promise((ok) => this.createSelectorQuery().select(sel).boundingClientRect((r) => ok(r)).exec()); },
    /** 整块的顶边、写的那句的位置，屏幕坐标。画好了就从那张图往里收 PAD：图四边的负边距会把外面那一行也撑高，量行不准 */
    where() { return Promise.all([this._box('.ec'), this._box('.ec__ink'), this._box('.ec__img')]).then(([box, row, img]) => (box && row ? { top: box.top, x: row.left, y: img && img.height > 0 ? img.top + ink.PAD : row.top, w: row.width, drawn: !!(img && img.height > 0) } : null)); },
    _free() {
      invalidate(this);
      if (this._retiring) { this._retiring(); this._retiring = null; }
      const cv = this._cv;
      if (cv) { cv.width = cv.height = 0; this._cv = null; }
      // 同一批的下一句可以接着用这个节点，最后一张导出后才撤。
      if (this._up && this.data.primed) this._retiring = afterFrames(beats, cv, 2, () => {
        this._retiring = null;
        if (this._up) this.setData({ primed: false });
      });
    },
    /* 图丢了（临时文件被清）：这一句先显示普通文字，再补画一次 */
    lost(e) {
      const i = Number(e.currentTarget.dataset.i), m = this.data.m, s = m && m.said[i], row = this.data.rows[i];
      if (!s || !row || !row.img) return;
      this.setData({ ['rows[' + i + '].img']: '' });
      if (this._retry === this._sig + i) return;
      this._retry = this._sig + i;
      const turn = this._turn, p = this.properties;
      this._box('.ec__w').then((r) => {
        const o = { look: this.data.lk, pal: model.palOf(p.pal), font: p.font, width: Math.max(120, (r && r.width) || 317) };
        press.drop(model.inkKey(s, o));
        return press.turn(() => (this._up && this._turn === turn ? this._draw(i, s, o) : null)).then((v) => {
          if (!this._up || this._turn !== turn) return;
          if (v) { press.put(model.inkKey(s, o), v); this._place(i, v); } else { this._free(); this.setData({ busy: false }); }
        });
      });
    },
    /* 圆记号的图丢了：先回到素圆，再补画一次 */
    lostDot() {
      const m = this.data.m, o = { look: this.data.lk, pal: this.data.pl };
      if (!m || !this.data.dot) return;
      this.setData({ dot: '' });
      if (this._redot === this._sig) return;
      this._redot = this._sig;
      press.drop(model.dotKey(m, o));
      this._mark(m, o, this._turn);
    },
    /* 每份数据只报一次；换主题重画、后来才知道错过几次，都不再报 */
    _done(m) {
      const k = JSON.stringify(Object.assign({}, m, { misses: null, clean: null }));
      if (this._told === k) return;
      this._told = k;
      this.fireDone();
    },
  },
});
