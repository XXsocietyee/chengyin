const FLY_MS = 320;   // 碎片收进背包的飞走时长(= --cy-motion-read-transition;原 520,2026-11-21 阅读面提速)
const reducedMotionBehavior = require('../../../../behaviors/reduced-motion.js');

Component({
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
    step: { type: String, value: '' },
    // wave-2(gap_looks #15,原型 stamps.js):碎片按主题外观换成那一种「收藏品」——
    // 纸本 = 打孔邮票 + 邮戳,星尘 = 玻璃星图徽章,末世 = 这一路天气的珐琅徽章,城市 = 地铁车票,圣诞 = 毛衣针脚票;'' = 原样
    kind: { type: String, value: '' },
    // 末世徽章的天气(theme-look climate 小写:clear / rain / storm / sand / snow / fog)
    weather: { type: String, value: '' }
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
