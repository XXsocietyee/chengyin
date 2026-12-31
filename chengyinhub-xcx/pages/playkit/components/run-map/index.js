'use strict';
/* run-map · 结局后的路线图。总控在结局讲完、点了收下以后挂它（run-stage 的 map 那一场），先后在 pages/play/utils/play-order.js。
   住在 playkit 分包：playrun 只剩几 KB。接法同 run-passport：属性 show look pal pet reduced run data。
   data：{ name: 主题名, stops: [{ name, pic, lat, lng }] 照走的先后, art: { 动作: { url, w, h } } 宠物的图, map 可能没有, out }
     map：{ meta, pics: [没亮, 亮 1, 亮 2, 亮 3, 高低] } 这条路线自己的底图；没有、或者有一张没下来，用代码画的底
     film：这条线照真城市做的片子（playkit/utils/film.js），all 这条线所有的站：最后一格当底，见 real.js；对不上就当没有
     far：星尘、城市垫在底下的掷骰场景远景 { src 手机里已经有的（没有就空）, tiny 包里那张 }
     out：护照的第一格画出来了，从停下来的那一格收拢
     warm：最后一颗骰子停住就挂上，先备好、看不见、不动；不给了（点了收下）马上演。这时底还没备好就走不带底图的，连那个都没好就让结局那一屏留着等，等不到才去护照
     hush：骰子那块画布还没还，先不动手：不建画布、不解图。这时点了收下，结局那一屏留着等；不给了马上备
   事件：done 走完了，停在看全程的那一格等着；act { type: 'map', payload: { step } }：ready 先备着的都好了（或者备不好，不用再等）、wait 点了还没备好、在等（再点不算）、up 第一格画出来了（带最后一站在屏幕哪儿）、gone 收拢完了、fail 画不出来 */
const { open, EXIT } = require('./film.js');
const { real } = require('./real.js');
const { dimOf } = require('../../utils/far.js');
const { MAX_SIDE } = require('../../../../utils/canvas-scale.js');
const SHARP = 1.5;      // 画布比页面像素密几倍，同护照
const LIGHT = 1.1;      // 轻一档
const FRAME = 200;      // 前台掉到每秒 5 帧也能按时演完；切后台由 hide 停表
const STILL = 1100;     // 减弱动态：直接是走完的样子，停这么久
const FADE = 400;       // 减弱动态：淡掉
const LATE = 5000;      // 先备着的时候：站点图最多等多久
const WAIT = 6000;      // 点了还没备好：结局那一屏留着，最多等这么久
const SOLID = 1500;     // 演满这么久才认第二下
const GAP = 16;         // 先备着的时候，一步和一步之间让出一帧
const PIC = 15000, BASE = 4000;   // 站点图、底图等多久算没有
/* 控制台只准固定的字（tests/unit/no-sensitive-console.test.js）：一种情形一句，时间分档 */
const SKIP = {
  canvas: () => console.warn('[run-map] 跳过：没画布'),
  webgl: () => console.warn('[run-map] 跳过：没有 WebGL'),
  shader: () => console.warn('[run-map] 跳过：着色器'),
  tex: () => console.warn('[run-map] 跳过：贴图'),
  other: () => console.warn('[run-map] 跳过：别的报错'),
};
const LATE_AT = {
  hush: () => console.warn('[run-map] 跳过：没备好，在等骰子的画布'),
  pic: () => console.warn('[run-map] 跳过：没备好，在等图'),
  land: () => console.warn('[run-map] 跳过：没备好，在画底'),
  board: () => console.warn('[run-map] 跳过：没备好，在画站牌'),
  pet: () => console.warn('[run-map] 跳过：没备好，在画宠物'),
  shader: () => console.warn('[run-map] 跳过：没备好，在编着色器'),
};
const WENT = {
  full: [() => console.warn('[run-map] 走了，备了不到 1 秒，带底图'), () => console.warn('[run-map] 走了，备了 1 到 3 秒，带底图'), () => console.warn('[run-map] 走了，备了 3 秒以上，带底图')],
  bare: [() => console.warn('[run-map] 走了，备了不到 1 秒，不带底图'), () => console.warn('[run-map] 走了，备了 1 到 3 秒，不带底图'), () => console.warn('[run-map] 走了，备了 3 秒以上，不带底图')],
};

Component({
  options: { virtualHost: true },   // 自己这一层铺满总控那一层，不另包一层；Skyline 里不用 fixed
  properties: { show: { type: Boolean, value: false }, look: { type: String, value: 'stardust' }, pal: { type: String, value: 'default' }, pet: { type: String, value: 'peng' }, run: { type: Object, value: null }, reduced: { type: Boolean, value: false }, data: { type: Object, value: null } },
  data: { on: false, cv: false, ready: false, wait: false, gone: false, credit: false, say: '', attr: '\u00a9 OpenStreetMap 贡献者' },
  observers: {
    // 总控每变一次都重给一遍 data：站没换就不从头来，只看要不要收拢
    'show, data'(show, data) { const job = this._job; if (job && show && data && job.key === this._sign() && !(data.warm && !job.warm)) { if (job.warm && !data.warm) this._begin(job); if (job.hush && !data.hush) this._lay(job); if (data.out) this._leave(job); return; } if (show) this._open(); else this._close(); },
  },
  lifetimes: { attached() { this._live = true; if (this.data.show) this._open(); }, detached() { this._live = false; this._close(); } },
  pageLifetimes: {
    hide() { const job = this._job; if (job) { job.away = true; this._stop(job); } },
    // 回来接着走。后台里显卡被收走了就重备一张，从停下的那一刻接
    show() { const job = this._job; if (!job || !job.away) return; job.away = false; if (job.film && job.gl.isContextLost && job.gl.isContextLost()) this._open(job); else this._go(job); },
    resize() { if (this._job && this._job.film) this._open(this._job); },
  },
  methods: {
    noop() {},
    _sign() { return JSON.stringify([this.data.look, ((this.data.data || {}).stops || []).map((s) => [s.name, s.lat, s.lng])]); },
    _tell(step, more) { this.triggerEvent('act', { type: 'map', payload: { step, ...more } }); },
    _open(from) {
      const d = this.data.data || {};
      if (!this._live) return;
      this._close();
      if (!d.stops || !d.stops.length || (d.warm && !d.stops.some((q) => q.lat != null))) return;
      const job = this._job = { key: this._sign(), t: 0, clk: 0, out: -1, raf: 0, held: new Set(), pics: [], sheets: [], warm: !!d.warm, born: Date.now(), step: 'shader' };
      if (from) Object.assign(job, { t: from.t, clk: from.clk, out: from.out, over: from.over, again: true });
      if (d.hush) { job.hush = true; job.step = 'hush'; if (!job.warm) this._hold(job); return; }
      this._lay(job);
    },
    // 动手：到这里才有画布
    _lay(job) {
      const d = this.data.data; job.hush = false; job.step = 'shader'; job.born = Date.now();
      this.setData({ on: true, cv: true, ready: false, wait: !!job.waiting, gone: false, credit: false, say: (d.name ? d.name + '，' : '') + '走过 ' + d.stops.map((s) => s.name).join('、') }, () => this._mount(job, d));
    },
    async _mount(job, d) {
      const alive = () => this._job === job, later = (ms) => new Promise((ok) => { const id = setTimeout(() => { job.held.delete(q); ok(alive()); }, ms), q = () => { clearTimeout(id); ok(false); }; job.held.add(q); });
      try {
        const canvas = await new Promise((ok) => this.createSelectorQuery().select('#scene').fields({ node: true }).exec((r) => ok(r && r[0] && r[0].node)));
        if (!alive()) return;
        if (!canvas) { job.why = 'canvas'; throw new Error('run-map: 没有画布'); }
        const win = wx.getWindowInfo(), sw = win.windowWidth, sh = win.windowHeight, size = (ratio) => { const k = Math.min(ratio, MAX_SIDE / Math.max(sw, sh)); canvas.width = Math.round(sw * k); canvas.height = Math.round(sh * k); };
        job.canvas = canvas; job.size = size; size(Math.min(win.pixelRatio || 2, SHARP));
        const gl = job.gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: true, depth: false });
        if (!gl) { job.why = 'webgl'; throw new Error('run-map: 没有 WebGL'); }
        const make = (width, height) => { const c = wx.createOffscreenCanvas({ type: '2d', width, height }); job.sheets.push(c); return c; };
        let pen = null; try { pen = make(1, 1); } catch (e) { /* 没有二维画布：站图、宠物当没有 */ }   // 画进二维画布的图（站图、宠物）由它建：手机上 WebGL 画布建的图，画过去是空的。直接上贴图的（远景、底图）还是 WebGL 那块建
        // 下不来的给 null，画的那边自己用别的顶上
        const image = (src, ms, from = canvas) => (!src || !from ? Promise.resolve(null) : new Promise((ok) => { try { const im = from.createImage(); job.pics.push(im); im.onload = () => ok(im); im.onerror = () => ok(null); later(ms).then(() => ok(null)); im.src = src; } catch (e) { ok(null); } }));
        const far = d.far ? [image(d.far.src, BASE), image(d.far.tiny, BASE)] : null, art = d.art || {}, sheets = Object.keys(art).reduce((a, k) => Object.assign(a, { [k]: image(art[k].url, PIC, pen) }), {});
        const base = { gl, sw, sh, look: this.data.look, dim: dimOf(this.data.look, this.data.pal), far, stops: d.stops, sheets, cell: (k) => art[k], still: this.data.reduced, alive, wait: later, rest: () => later(job.warm ? GAP : 0), moving: () => !!job.film && !job.warm && (!job.over || job.out >= 0), step: (s) => { job.step = s; }, make }, pics = d.stops.map((s) => image(s.pic, PIC, pen));
        // 先备一份不带底图的：很快，点得早就走它
        if (!job.again) { const bare = await open({ ...base, pics, bare: true, late: 1 }); if (!alive()) { bare.off(); return; } bare.took = Date.now() - job.born; job.bare = bare; if (!job.warm) { this._up(job, bare); return; } }
        if (d.map) job.step = 'pic';
        const map = d.map ? { meta: d.map.meta, pics: await Promise.all(d.map.pics.map((u) => image(u, BASE))) } : null;
        const town = map ? null : await real({ film: d.film, all: d.all, pics, look: this.data.look, pal: this.data.pal, sw, sh, image, wait: BASE, pen, make }).catch(() => null);   // 真底备不成：照旧抽象路线
        if (!alive()) return;
        const film = await open({ ...base, map, pics, ...town, late: job.warm ? LATE : 0, alive: () => alive() && (job.again || job.warm) });
        if (!alive() || !(job.again || job.warm)) { film.off(); return; }
        if (town) town.free();
        job.credit = !!town || (!!map && map.pics.every(Boolean)); film.took = Date.now() - job.born;
        if (job.warm) { job.full = film; film.frame(0, 0); this._tell('ready'); return; }
        this._up(job, film);
      } catch (e) {
        if (!alive() || job.film) return;
        if (job.bare) { if (!job.warm) this._up(job, job.bare); return; }   // 带底图那份坏了：走不带的
        SKIP[job.why || (e && e.tex ? 'tex' : job.step === 'shader' ? 'shader' : 'other')](); job.bad = true; if (job.warm) this._tell('ready'); else this._quit(job);
      }
    },
    // 点了收下：备到哪儿就从哪儿走；一样都没备好就等一小会儿
    _begin(job) {
      job.warm = false;
      const film = job.full || job.bare;
      if (film) { this._up(job, film); return; }
      if (job.bad) this._quit(job); else this._hold(job);
    },
    // 等着：结局那一屏往里推（run-stage 接 wait），这一层接住后面的点击，不算数。备好了 _up 接着演；到点还没好才去护照
    _hold(job) {
      if (job.waiting || job.film) return;
      job.waiting = true; this.setData({ on: true, wait: true }); this._tell('wait');
      const id = setTimeout(() => { if (this._job === job && !job.film) { if (!job.bad) LATE_AT[job.step](); this._quit(job); } }, WAIT); job.held.add(() => clearTimeout(id));
    },
    _quit(job) { if (this._job !== job) return; this._close(); this._tell('fail'); },
    _up(job, film) {
      const alive = () => this._job === job;
      if (job.film || !alive()) return;   // 等护照时重建的画布也要接管末帧，over 只管不重复发 done
      job.film = film; if (!job.again) WENT[film.bare ? 'bare' : 'full'][film.took < 1000 ? 0 : film.took < 3000 ? 1 : 2](); if (film !== job.full && job.full) job.full.off(); if (film !== job.bare && job.bare) job.bare.off(); job.bare = job.full = null;
      this._draw(job);
      if (job.over) film.stay();
      job.waiting = false; this.setData({ ready: true, wait: false, credit: !!job.credit }, () => { if (!alive()) return; if (!job.again) this._tell('up', film.end()); if ((this.data.data || {}).out) this._leave(job); this._go(job); });
    },
    _draw(job) { if (job.out >= 0 && !this.data.reduced) job.film.gone(job.out, job.clk); else job.film.frame(Math.min(job.t, job.film.ms), job.clk); },
    _go(job) {
      if (job.raf || !job.film || job.away) return;
      let last = Date.now(), n = 0;
      const step = () => {
        job.raf = 0;
        if (this._job !== job || job.away) return;
        const now = Date.now(), gap = now - last, ms = Math.min(FRAME, Math.max(0, gap)), end = this.data.reduced ? STILL : job.film.ms; last = now; n += 1;
        job.t += ms; job.clk += ms; if (job.out >= 0) job.out += ms;
        if (job.out >= (this.data.reduced ? FADE : EXIT)) { this._close(); this._tell('gone'); return; }
        const was = job.film.level; if (job.film.pace(gap) !== was) job.size(LIGHT);   // 轻一档：画布小一点，事情一样不少
        if (!this.data.reduced && (job.t < end || job.out >= 0 || n % 3 === 0)) this._draw(job);   // 停着等的时候只有宠物在动，三帧画一次
        if (job.t >= end && !job.over) { job.over = true; this._draw(job); job.film.stay(); this.triggerEvent('done', {}); if (job.film) job.film.fill().then((did) => { if (did && this._job === job && job.out < 0) this._draw(job); }); }
        if (this._job === job && !job.away) job.raf = job.canvas.requestAnimationFrame(step);
      };
      job.raf = job.canvas.requestAnimationFrame(step);
    },
    _stop(job) { if (job.raf) job.canvas.cancelAnimationFrame(job.raf); job.raf = 0; },
    // 演满 1.5 秒以后点一下，跳到停下来那一格；早了、再点都不算
    onTap() { const job = this._job; if (job && job.film && !job.over && job.clk >= SOLID) job.t = Math.max(job.t, job.film.ms - .4); },
    _leave(job) { if (job.out >= 0 || !job.film) return; job.out = 0; this.setData({ gone: true }); },
    _close() {
      const job = this._job;
      if (!job) return;
      this._job = null;
      this._stop(job);
      job.held.forEach((f) => f());
      [job.film, job.bare, job.full].forEach((f) => f && f.off());
      job.pics.forEach((im) => { im.src = ''; }); job.sheets.forEach((c) => { c.width = c.height = 0; });   // 解出来的图、画过的画布都还掉
      const lost = job.gl && !(job.gl.isContextLost && job.gl.isContextLost()) && job.gl.getExtension('WEBGL_lose_context'); if (lost && lost.loseContext) lost.loseContext();   // 画笔也还；再开是新的一块画布
      if (job.canvas) { job.canvas.width = 1; job.canvas.height = 1; }
      if (this._live) this.setData({ on: false, cv: false, ready: false, wait: false, gone: false });
    },
  },
});
