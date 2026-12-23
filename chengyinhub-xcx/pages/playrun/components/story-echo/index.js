const ink = require('./ink.js');
const model = require('./model.js');
const press = require('./press.js');

Component({
  properties: {
    show: { type: Boolean, value: true },
    look: { type: String, value: 'stardust' },
    pal: { type: String, value: 'default' },
    run: { type: null, value: null },
    reduced: { type: Boolean, value: false },
    font: { type: String, value: '' },   // 手写字体名；页面确认字体装好了再传，没装好传空
    data: { type: null, value: null },
  },
  data: { m: null, lk: 'stardust', rows: [], job: -1 },
  observers: {
    'show, look, pal, font, data': function () { this._sync(); },
  },
  lifetimes: {
    ready() { this._up = true; this._sync(); },
    detached() { this._up = false; this._turn = (this._turn || 0) + 1; this._free(); },
  },
  methods: {
    _sync() {
      if (!this._up) return;
      const p = this.properties;
      if (!p.show) { this._sig = ''; this._turn = (this._turn || 0) + 1; this._free(); this.setData({ m: null, rows: [], job: -1 }); return; }
      const m = model.view(p.data), lk = model.lookOf(p.look), pal = model.palOf(p.pal);
      const sig = JSON.stringify([m, lk, pal, p.font]);
      if (sig === this._sig) return;
      this._sig = sig;
      const turn = this._turn = (this._turn || 0) + 1;
      this._free();
      const rows = m.said.map((s) => ({ text: s.text, after: s.after, h: Math.round(Math.max(1, s.lines.length) * s.fs * 1.42), img: '', w: 0, ih: 0 }));
      this.setData({ m, lk, rows, job: -1 }, () => {
        if (!m.said.length) { this._done(m); return; }
        this._write(m, { look: lk, pal, font: p.font }, turn);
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
            if (v) this._place(i, v); else { this._free(); this.setData({ job: -1 }); }
            next(i + 1);
          });
        };
        next(0);
      });
    },
    _place(i, v) { this.setData({ job: -1, ['rows[' + i + '].img']: v.src, ['rows[' + i + '].w']: v.w, ['rows[' + i + '].ih']: v.h, ['rows[' + i + '].h']: v.h - ink.PAD * 2 }); this._free(); },
    _draw(i, s, o) {
      return new Promise((ok) => {
        this.setData({ job: i }, () => {
          this.createSelectorQuery().select('.ec__cv').fields({ node: true }).exec((res) => {
            const cv = res && res[0] && res[0].node;
            if (!cv) { ok(null); return; }
            this._cv = cv;
            const g = cv.getContext('2d'), info = (wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()) || {};
            const l = ink.layout(ink.measurer(g, o.font), s, { fs: s.fs, width: o.width }), z = model.sizeOf(l, info.pixelRatio);
            cv.width = z.pw; cv.height = z.ph;
            g.setTransform(z.k, 0, 0, z.k, ink.PAD * z.k, ink.PAD * z.k);
            const off = typeof wx.createOffscreenCanvas === 'function' ? (w, h) => wx.createOffscreenCanvas({ type: '2d', width: w, height: h }) : null;
            ink.paint(g, l, { look: o.look, pal: o.pal, font: o.font, p: 1, own: true, off, scale: z.k });
            wx.canvasToTempFilePath({ canvas: cv, fileType: 'png', success: (r) => ok({ src: r.tempFilePath, w: z.w, h: z.h }), fail: () => ok(null) }, this);
          });
        });
      });
    },
    _box(sel) { return new Promise((ok) => this.createSelectorQuery().select(sel).boundingClientRect((r) => ok(r)).exec()); },
    _free() { if (this._cv) { this._cv.width = this._cv.height = 0; this._cv = null; } },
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
          if (v) { press.put(model.inkKey(s, o), v); this._place(i, v); } else { this._free(); this.setData({ job: -1 }); }
        });
      });
    },
    /* 每份数据只报一次；换主题重画不再报 */
    _done(m) {
      const k = JSON.stringify(m);
      if (this._told === k) return;
      this._told = k;
      this.triggerEvent('done', {});
    },
  },
});
