const base = require('../../core/base-behavior.js');
const { canvasClock } = require('../../core/clock.js');
const { createNudge } = require('../../core/nudge.js');
const { skin } = require('../../skins/index.js');
const { LENGTH, SAY, plan, frame, still } = require('./engine/draw.js');

// 手势示范。只画，不收触摸，不发任何事件。用法见 API.md。
Component({
  behaviors: [base],
  properties: {
    kind: { type: String, value: 'tap' },
    from: { type: Object, value: null },
    to: { type: Object, value: null },
    // 读屏念的那一句；不写用默认的
    label: { type: String, value: '' },
    // 跟着外面的示范一起动时写 true，由外面调 play / still
    driven: { type: Boolean, value: false },
  },
  data: { on: false, say: '', parts: [], moves: [] },
  observers: {
    'show, kind, from, to, look, pal, reduced, label, driven': function changed() {
      if (this.live) this.begin();
    },
  },
  lifetimes: {
    attached() {
      this.live = true;
      this.clock = canvasClock(null);
      this.begin();
    },
    detached() {
      this.live = false;
      if (this.nudge) this.nudge.free();
      this.clock.free();
    },
  },
  pageLifetimes: {
    hide() {
      this.pause();
    },
    show() {
      this.resume();
    },
  },
  methods: {
    // 属性变了就当成新的一步，从头示范
    begin() {
      if (this.nudge) this.nudge.free();
      this.nudge = null;
      const { show, kind, from, to, look, pal, reduced, label, driven } = this.properties;
      this.opt = show && from ? { kind, from, to, skin: skin(look, pal) } : null;
      this.busy = false;
      this.setData({
        on: false,
        moves: [],
        parts: this.opt ? plan(this.opt) : [],
        say: this.opt ? label || SAY[kind] || SAY.tap : '',
      });
      if (!this.opt || driven) return;
      this.nudge = createNudge({
        clock: this.clock,
        reduced,
        length: LENGTH[kind] || LENGTH.tap,
        play: (p) => this.play(p),
        still: (on) => this.still(on),
      });
      this.nudge.start();
    },
    play(p) {
      if (!this.opt) return;
      if (p <= 0 || p >= 1) {
        this.rest();
        return;
      }
      // 上一帧还没画完就跳过这一帧，不排队
      if (this.busy) return;
      this.paint(frame(this.opt, p));
    },
    still(on) {
      if (!this.opt) return;
      if (on) this.paint(still(this.opt));
      else this.rest();
    },
    paint(moves) {
      this.busy = true;
      this.setData({ on: true, moves }, () => {
        this.busy = false;
      });
    },
    rest() {
      if (this.data.on) this.setData({ on: false });
    },
    // 手碰到了：立刻收起，五秒没动再示范
    touch() {
      if (this.nudge) this.nudge.touch();
    },
    // 这一步做完了
    done() {
      if (this.nudge) this.nudge.done();
      this.rest();
    },
    pause() {
      if (this.nudge) this.nudge.pause();
    },
    resume() {
      if (this.nudge) this.nudge.resume();
    },
  },
});
