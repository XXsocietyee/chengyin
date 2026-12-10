// gk-mark · 判定记号(2026-12-07 原型 web/src/world/dither.js ditherCheck / ditherCross → 正式,kitsA 车道)
//
// 原型:勾在 180ms 后用 520ms 从 4×4 Bayer 点阵里显出来,叉 60ms 后 240ms(快一倍)。
// 这里分四步切类(s1–s3 三张 Bayer 遮罩,s4 实图),不加 @keyframes;减少动态时直接实图。
// 只画记号,不碰判定 —— 对错永远来自服务端回执。

const { attach } = require('../../../../utils/i18n.js');
const I18N_NS = require('../../i18n/playkit.js');
const reducedMotionBehavior = require('../../../../behaviors/reduced-motion.js');

/** 原型时序:ok → [延时, 每步间隔];四步(三张遮罩 + 实图) */
function timeline(ok) {
  return ok ? { delay: 180, step: 130 } : { delay: 60, step: 60 };
}

Component({
  behaviors: [reducedMotionBehavior],
  properties: {
    ok: { type: Boolean, value: true },
    size: { type: String, value: 'in' },   // in = 选项圆圈原位;big = 结果区
    seq: { type: Number, value: 0 },       // 换一个值 = 重新显出一次(同一行先错后又被判)
  },
  data: { step: 0 },
  observers: {
    'ok, seq': function () { this._run(); this._report(); },
  },
  lifetimes: {
    attached() { this._i18nOff = attach(this, I18N_NS); this._att = true; this._run(); this._report(); },
    detached() { if (this._i18nOff) this._i18nOff(); this._stop(); this._report(true); },
  },
  methods: {
    /* 报给这张卡的台面:玩法自己画了记号,回执兜底就不补 */
    _report(gone) {
      if (!this._att) return;   // 属性初值的 observer 先于 attached:那时还找不到宿主
      const pol = gone ? '' : (this.data.ok ? 'ok' : 'no');
      if (pol === (this._pol || '')) { if (pol && this._stageRef && this._stageRef.markSeen) this._stageRef.markSeen(pol, 0); return; }
      if (!this._stageRef) {
        try {
          const owner = typeof this.selectOwnerComponent === 'function' ? this.selectOwnerComponent() : null;
          this._stageRef = owner && typeof owner.selectComponent === 'function' ? owner.selectComponent('#cy-play-stage') : null;
        } catch (e) { this._stageRef = null; }   // 宿主里没有台面(判定屏 / 台面自己那一行):不计
      }
      const st = this._stageRef;
      if (st && typeof st.markSeen === 'function') { if (this._pol) st.markSeen(this._pol, -1); if (pol) st.markSeen(pol, 1); }
      this._pol = pol;
    },
    _stop() { (this._timers || []).forEach(clearTimeout); this._timers = []; },
    _run() {
      this._stop();
      if (this.data.reducedMotion) { if (this.data.step !== 4) this.setData({ step: 4 }); return; }
      if (this.data.step !== 0) this.setData({ step: 0 });
      const t = timeline(this.data.ok);
      for (let s = 1; s <= 4; s++) this._timers.push(setTimeout(() => this.setData({ step: s }), t.delay + t.step * (s - 1)));
    },
  },
});
