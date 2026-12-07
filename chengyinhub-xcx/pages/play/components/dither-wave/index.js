// 答对那一刻的抖点波(wave-2,gap_looks #17):宿主把 play 从 0 变成非 0 就从底部(或 origin-x / origin-y 比例点)扫一波。
// 一次性、约 1 秒、不拦点击(pointer-events:none),画完就清掉;降低动态不画。逐帧 canvas.requestAnimationFrame,不 setData。
const reducedMotionBehavior = require('../../../../behaviors/reduced-motion.js');
const wave = require('../../utils/dither-wave.js');

Component({
  behaviors: [reducedMotionBehavior],
  properties: {
    play: { type: Number, value: 0, observer(v, old) { if (v && v !== old) this._run(); } },
    originX: { type: Number, value: 0.5 },
    originY: { type: Number, value: 1 },
  },
  lifetimes: { detached() { this._gone = true; } },
  methods: {
    _run() {
      if (this.data.reducedMotion || this._gone) return;
      const token = (this._token || 0) + 1;
      this._token = token;
      this.createSelectorQuery().select('#dw').fields({ node: true, size: true }).exec((res) => {
        const item = res && res[0];
        if (!item || !item.node || this._gone || this._token !== token) return;
        const cv = item.node, ctx = cv.getContext('2d'), W = item.width, H = item.height;
        if (!W || !H) return;
        const dpr = (wx.getWindowInfo && wx.getWindowInfo().pixelRatio) || 2;
        cv.width = W * dpr; cv.height = H * dpr; ctx.scale(dpr, dpr);
        const ox = W * this.data.originX, oy = Math.max(0, H * this.data.originY - 24), t0 = Date.now();
        const step = () => {
          if (this._gone || this._token !== token) return;
          const t = Math.min(1, (Date.now() - t0) / wave.DUR_MS);
          ctx.clearRect(0, 0, W, H);
          if (t >= 1) return;
          const cells = wave.frame(t, W, H, ox, oy);
          for (let i = 0; i < cells.length; i++) { const c = cells[i]; ctx.fillStyle = c.c; ctx.fillRect(c.x, c.y, c.s, c.s); }
          cv.requestAnimationFrame(step);
        };
        cv.requestAnimationFrame(step);
      });
    },
  },
});
