/* 一颗能拎、能甩的二十面骰。画和算都在 engine/，这里只接画布、手指和属性。
   事件：act {type, payload} 要问服务器；feel {name} 要震动；done {n, face} 停好了。 */
const {createPlay} = require('./engine/play');
const {canvasClock} = require('../../core/clock.js');
const base = require('../../core/base-behavior.js');

Component({
  options: {styleIsolation: 'isolated'},
  behaviors: [base],
  properties: {petName: {type: String, value: ''}},
  data: {mounts: []},
  lifetimes: {detached() { this.close(); }},
  pageLifetimes: {show() { if (this.play) this.play.start(); }, hide() { if (this.play) { this.play.drop(); this.play.stop(); } }},
  observers: {
    'show, look, pal, reduced, run.enabled'(show, look, pal, reduced, enabled) { const k = show && enabled !== false ? [look, pal, reduced].join() : ''; if (k === (this.key || '')) return; const again = k && this.key; this.key = k; k ? (again ? this.again() : this.open()) : this.close(); },
    run(run) { if (this.play) this.play.take(run); }
  },
  methods: {
    /* 换一块新画布再画：外观换了、显卡丢了都走这里。演到哪了要带过去，不然等它的页面会一直等 */
    again() { const m = this.play ? this.play.memo() : this.memo; this.open(m); },
    open(memo) {
      this.close(); this.memo = memo; const id = this.seq = (this.seq || 0) + 1;
      this.setData({mounts: [id]}, () => this.createSelectorQuery().select('.rd__c').fields({node: true, size: true, rect: true}).exec(r => {
        const q = r && r[0], c = q && q.node; if (!c || id !== this.seq || !q.width) return;
        const dpr = (wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()).pixelRatio || 2, p = this.properties, clock = canvasClock(c); this.box = q;
        this.play = createPlay({
          canvas: c, W: q.width, H: q.height, dpr: Math.min(2, dpr), look: p.look, pal: p.pal, reduced: p.reduced, run: p.run, data: p.data || {}, was: memo, clock,
          canvas2d: (width, height) => wx.createOffscreenCanvas({type: '2d', width, height}),
          onLost: () => wx.nextTick(() => { if (id === this.seq) this.again(); }),
          say: (k, d) => this.triggerEvent(k, d)
        });
        this.clock = clock; this.play.start();
      }));
    },
    close() { this.seq = (this.seq || 0) + 1; if (this.play) this.play.free(); if (this.clock) this.clock.free(); this.play = this.clock = this.memo = null; if (this.data.mounts.length) this.setData({mounts: []}); },
    at(e) { const t = e.touches[0] || e.changedTouches[0]; return {x: t.clientX - this.box.left, y: t.clientY - this.box.top}; },
    down(e) { if (this.play) this.play.down(this.at(e), e.timeStamp); },
    move(e) { if (this.play) this.play.move(this.at(e), e.timeStamp); },
    up(e) { if (e) this.last = e.timeStamp; if (this.play) this.play.up(); },
    drop() { if (this.play) this.play.drop(); },
    /* 读屏双击只来 tap，没有手指 */
    tap(e) { if (this.play && !(e.timeStamp - this.last < 600)) this.play.cast(); }
  }
});
