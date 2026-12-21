/* 完成页勋章堆(2026-10-22 业主:多枚勋章叠放;统计用字形图标,不用圆章)。
   2026-12-07 业主规则「按钮,不要滑动」:去掉左右拖动,改成 上一枚 / 下一枚 两颗按钮(点勋章本身仍是下一枚)。
   order = 当前从前到后的下标顺序;poses 由 order 算出每枚的变换。 */
function poseOf(depth, n) {
  if (depth === 0) return 'z-index:' + (n + 1) + ';transform:translate(0,0) rotate(0deg);';
  const d = Math.min(depth, 3);
  return 'z-index:' + (n - depth) + ';opacity:' + (depth > 2 ? 0 : 1) + ';transform:translate(' + (d * 26) + 'rpx,' + (d * -18) + 'rpx) scale(' + (1 - d * 0.07) + ');';
}

/* z46 Q99a:勋章名一行放不下(300rpx 宽、32rpx 字约 9 个汉字)就整叠卡加高一行,两行名不顶卡边;一行的照旧。
   汉字等宽记 1,其余(空格 / 字母 / 数字 / ·)记 0.55,留一点余量按 8.5 算。 */
function twoLines(name) {
  let w = 0;
  for (const ch of String(name || '')) w += /[\u2E80-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF]/.test(ch) ? 1 : 0.55;
  return w > 8.5;
}

Component({
  options: { styleIsolation: 'isolated' },
  properties: {
    items: { type: Array, value: [] },
    reducedMotion: { type: Boolean, value: false },
  },
  data: { order: [], poses: [], tall: false },
  observers: {
    items(list) { this._order = (list || []).map((_, i) => i); this.setData({ tall: (list || []).some((it) => it && twoLines(it.name)) }); this._paint(); },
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
