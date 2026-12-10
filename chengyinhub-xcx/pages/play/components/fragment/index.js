const { attach } = require('../../../../utils/i18n.js');
const I18N_NS = require('../../i18n/play.js');
const FLY_MS = 320;   // 碎片收进背包的飞走时长(= --cy-motion-read-transition;原 520,2026-11-21 阅读面提速)
const reducedMotionBehavior = require('../../../../behaviors/reduced-motion.js');

Component({
  lifetimes: {
    attached() {
      this._i18nOff = attach(this, I18N_NS);
    },
    detached() {
      if (this._i18nOff) this._i18nOff();
    },
  },
  behaviors: [reducedMotionBehavior],
  properties: {
    show: { type: Boolean, value: false, observer(v) {
      clearTimeout(this._flipT);
      if (!v) return;
      this.setData({ flip: false, fly: false });
      if (this.data.reducedMotion) this.setData({ flip: true });
      else this._flipT = setTimeout(() => { if (!this._gone) this.setData({ flip: true }); }, 30);
    } },
    text: { type: String, value: '' },
    step: { type: String, value: '' }
  },
  data: { flip: false, fly: false },
  lifetimes: { detached() { this._gone = true; clearTimeout(this._flipT); clearTimeout(this._flyT); } },
  methods: {
    // M10 碎片飞入手记:轻触先播放飞向左下手记 fab 的动画(520ms),落定再通知页面收尾
    onTap() {
      if (this.data.fly) return;
      if (this.data.reducedMotion) {
        this.triggerEvent('done');
        return;
      }
      this.setData({ fly: true });
      clearTimeout(this._flyT);
      this._flyT = setTimeout(() => { if (this._gone) return; this.triggerEvent('done'); this.setData({ fly: false }); }, FLY_MS);
    }
  }
});
