/* 完成页勋章堆(2026-10-22 业主:多枚勋章叠放;统计用字形图标,不用圆章)。
   2026-12-07 业主规则「按钮,不要滑动」:去掉左右拖动,改成 上一枚 / 下一枚 两颗按钮(点勋章本身仍是下一枚)。
   order = 当前从前到后的下标顺序;poses 由 order 算出每枚的变换。 */
const { attach } = require('../../../../utils/i18n.js');
const I18N_NS = require('../../i18n/play.js');
function poseOf(depth, n) {
  if (depth === 0) return 'z-index:' + (n + 1) + ';transform:translate(0,0) rotate(0deg);';
  const d = Math.min(depth, 3);
  return 'z-index:' + (n - depth) + ';opacity:' + (depth > 2 ? 0 : 1) + ';transform:translate(' + (d * 26) + 'rpx,' + (d * -18) + 'rpx) scale(' + (1 - d * 0.07) + ');';
}

Component({
  lifetimes: {
    attached() {
      this._i18nOff = attach(this, I18N_NS);
    },
    detached() {
      if (this._i18nOff) this._i18nOff();
    },
  },
  options: { styleIsolation: 'isolated' },
  properties: {
    items: { type: Array, value: [] },
    reducedMotion: { type: Boolean, value: false },
  },
  data: { order: [], poses: [] },
  observers: {
    items(list) { this._order = (list || []).map((_, i) => i); this._paint(); },
  },
  methods: {
    _paint() {
      const order = this._order || [];
      const poses = [];
      order.forEach((idx, depth) => { poses[idx] = poseOf(depth, order.length); });
      this.setData({ order: order.slice(), poses });
    },
    _next() {
      const order = this._order || [];
      if (order.length < 2) { this._paint(); return; }
      order.push(order.shift());
      this._paint();
    },
    _prev() {
      const order = this._order || [];
      if (order.length < 2) return;
      order.unshift(order.pop());
      this._paint();
    },
    onTap() { this._next(); },
    onNext() { this._next(); },
    onPrev() { this._prev(); },
  },
});
