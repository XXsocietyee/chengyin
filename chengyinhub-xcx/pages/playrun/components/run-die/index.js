/* 一颗能拎、能甩的二十面骰。画和算都在 engine/，这里只接画布、手指和属性。
   事件：act {type, payload} 要问服务器；feel {name} 要震动；done {n, face} 停好了。 */
const {createPlay} = require('./engine/play');

Component({
  options: {styleIsolation: 'isolated'},
  properties: {
    show: {type: Boolean, value: false}, look: {type: String, value: 'stardust'}, pal: {type: String, value: 'default'}, reduced: {type: Boolean, value: false},
    run: {type: Object, value: null}, data: {type: Object, value: null}, pet: {type: String, value: 'peng'}, petName: {type: String, value: ''}
  },
  data: {mounts: []},
  lifetimes: {detached() { this.close(); }},
  pageLifetimes: {show() { if (this.play) this.play.scene.start(); }, hide() { if (this.play) { this.up(); this.play.scene.stop(); } }},
  observers: {
    'show, look, pal, reduced, run.enabled'(show, look, pal, reduced, enabled) { const k = show && enabled !== false ? [look, pal, reduced].join() : ''; if (k === (this.key || '')) return; this.key = k; k ? this.open() : this.close(); },
    run(run) { if (this.play) this.play.take(run); }
  },
  methods: {
    /* 换一块新画布再画：外观换了、显卡丢了都走这里 */
    open() {
      this.close(); const id = this.seq = (this.seq || 0) + 1;
      this.setData({mounts: [id]}, () => this.createSelectorQuery().select('.rd__c').fields({node: true, size: true, rect: true}).exec(r => {
        const q = r && r[0], c = q && q.node; if (!c || id !== this.seq || !q.width) return;
        const dpr = (wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()).pixelRatio || 2, p = this.properties; this.box = q;
        this.play = createPlay({
          canvas: c, W: q.width, H: q.height, dpr: Math.min(2, dpr), look: p.look, pal: p.pal, reduced: p.reduced, run: p.run, data: p.data || {},
          clock: {now: () => Date.now(), raf: f => c.requestAnimationFrame(f), caf: i => c.cancelAnimationFrame(i)},
          canvas2d: (width, height) => wx.createOffscreenCanvas({type: '2d', width, height}),
          onLost: () => wx.nextTick(() => { if (id === this.seq) this.open(); }),
          say: (k, d) => this.triggerEvent(k, d)
        });
        this.play.scene.start();
      }));
    },
    close() { this.seq = (this.seq || 0) + 1; if (this.play) this.play.free(); this.play = null; if (this.data.mounts.length) this.setData({mounts: []}); },
    at(e) { const t = e.touches[0] || e.changedTouches[0]; return {x: t.clientX - this.box.left, y: t.clientY - this.box.top}; },
    down(e) { if (this.play) this.play.down(this.at(e), e.timeStamp); },
    move(e) { if (this.play) this.play.move(this.at(e), e.timeStamp); },
    up(e) { if (e) this.last = e.timeStamp; if (this.play) this.play.up(); },
    drop() { if (this.play) this.play.up(true); },
    /* 读屏双击只来 tap，没有手指 */
    tap(e) { if (this.play && !(e.timeStamp - this.last < 600)) this.play.cast(); }
  }
});
