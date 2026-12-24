// 声音和念头共用：读到了（在屏上、上面没盖着别的）才出。组件自己给 SEL、_sync()、_play()；data.st 是 wait 才等。
const base = require('../../core/base-behavior.js');

module.exports = (SEL) => Behavior({
  behaviors: [base],
  properties: {
    run: { type: null, value: null },
    data: { type: null, value: null },
    hold: { type: Boolean, value: false },
  },
  observers: {
    'show, look, data, reduced'() { if (this._live) this._sync(); },
    hold() { if (this._live) this._go(); },
  },
  lifetimes: {
    attached() { this._live = true; this._sync(); },
    ready() { this._ready = true; this._watch(); },
    detached() { this._live = false; this._stop(); this._unwatch(); },
  },
  methods: {
    _watch() {
      this._unwatch(); this._seen = false;
      if (!this._ready || !this.data.v || this.data.st !== 'wait') return;
      this._io = this.createIntersectionObserver({ thresholds: [0, 0.5, 1] });
      this._io.relativeToViewport({ top: -90, bottom: -70 }).observe(SEL, (r) => { this._seen = r.intersectionRatio > 0; if (this._live) this._go(); });
    },
    _unwatch() { if (this._io) this._io.disconnect(); this._io = null; },
    _go() { if (this.data.v && this.data.st === 'wait' && !this.data.hold && this._seen) { this._unwatch(); this._play(); } },
  },
});
