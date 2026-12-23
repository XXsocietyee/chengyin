/* 一颗能拎、能甩的骰子：手机跑得动用 WebGL，跑不动用放图的，半路也能换。画和算都在 engine/。
   data: {at, film: {manifest, base}}；没有 film 就用代码画的那颗。事件：act、feel、done。 */
const base = require('../../core/base-behavior.js'), {canvasClock} = require('../../core/clock.js'), {pickCanvas} = require('../../core/canvas.js');
const {createScene} = require('../run-die/engine/scene'), {makeDie} = require('../run-die/engine/die');
const {createFlat} = require('./engine/flat'), {makeFilm} = require('./engine/film'), {createPick} = require('./engine/pick'), {createPlay} = require('./engine/play');

Component({
  behaviors: [base],
  options: {styleIsolation: 'isolated'},
  data: {mounts: []},
  lifetimes: {detached() { this.close(); }},
  pageLifetimes: {show() { if (this.play && this.play.scene) this.play.scene.start(); }, hide() { if (this.play && this.play.scene) { this.play.up(true); this.play.scene.stop(); } }},
  observers: {
    'show, look, pal, reduced, run.enabled'(show, look, pal, reduced, enabled) { const k = show && enabled !== false ? [look, pal, reduced].join() : ''; if (k === (this.key || '')) return; this.key = k; this.close(); if (k) this.open(); },
    run(run) { if (this.play) this.play.take(run); }
  },
  methods: {
    open() {
      const p = this.properties;
      this.play = createPlay({run: p.run, data: p.data || {}, say: (k, d) => this.triggerEvent(k, d)});
      this.pick = createPick({store: {get: k => wx.getStorageSync(k), set: (k, v) => wx.setStorageSync(k, v)}, onSwap: () => wx.nextTick(() => this.mount())});
      this.mount();
    },
    /* 换画法一定要换一块新画布：同一块不能先后拿两种 */
    mount() {
      if (!this.play) return; const id = this.seq = (this.seq || 0) + 1, type = this.pick.kind === 'gl' ? 'webgl' : '2d';
      this.setData({mounts: [{id, type}]}, () => pickCanvas(this, '.rf__c').then(q => {
        if (id !== this.seq || !q || !q.w) return; const p = this.properties, clock = canvasClock(q.canvas), dpr = (wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()).pixelRatio || 2;
        const o = {canvas: q.canvas, W: q.w, H: q.h, dpr: Math.min(2, dpr), look: p.look, pal: p.pal, reduced: p.reduced, clock, canvas2d: (width, height) => wx.createOffscreenCanvas({type: '2d', width, height}), film: p.data && p.data.film, onLost: () => this.pick && this.pick.lost()};
        const gl = type === 'webgl', S = gl ? createScene(o) : createFlat(o);
        this.createSelectorQuery().select('.rf').boundingClientRect(r => { this.box = r; }).exec();
        this.play.stage(S, gl ? makeDie : makeFilm); this.play.take(p.run); if (gl) this.pick.watch(S, clock);
      }));
    },
    close() { this.seq = (this.seq || 0) + 1; if (this.pick) this.pick.free(); if (this.play) this.play.free(); this.pick = this.play = null; if (this.data.mounts.length) this.setData({mounts: []}); },
    at(e) { const t = e.touches[0] || e.changedTouches[0], b = this.box || {left: 0, top: 0}; return {x: t.clientX - b.left, y: t.clientY - b.top}; },
    down(e) { if (this.play) this.play.down(this.at(e), e.timeStamp); },
    move(e) { if (this.play) this.play.move(this.at(e), e.timeStamp); },
    up(e) { this.last = e.timeStamp; if (this.play) this.play.up(); },
    drop() { if (this.play) this.play.up(true); },
    /* 读屏双击只来 tap，没有手指 */
    tap(e) { if (this.play && !(e.timeStamp - this.last < 600)) this.play.cast(); }
  }
});
