'use strict';
// 题面上盖的一张纸：线索板、已经拿到的线索，选择题里还有每个人。左右翻，点空白收起。颜色和字从外壳的 --pr-* 来
const { toList } = require('../q-shell/contract.js');
const FAR = 36;   // 横着走这么远才算翻

Component({
  properties: {
    pages: { type: null, value: [] },
    reduced: { type: Boolean, value: false },
  },
  data: { list: [], at: 0, dx: 0, on: false, held: false },
  observers: {
    pages(v) { const list = toList(v); this.setData({ list, at: Math.min(this.data.at, Math.max(0, list.length - 1)) }); },
  },
  lifetimes: { attached() { wx.nextTick(() => this.setData({ on: true })); } },
  methods: {
    turn(n) { const at = Math.max(0, Math.min(this.data.list.length - 1, this.data.at + n)); this.setData({ at, dx: 0, held: false }); },
    onDown(e) { const t = e.touches[0]; this.from = e.touches.length > 1 ? null : [t.clientX, t.clientY]; this.side = false; },
    onMove(e) {
      if (!this.from) return;
      const t = e.touches[0], x = t.clientX - this.from[0], y = t.clientY - this.from[1];
      if (!this.side) { if (Math.abs(x) < 8 || Math.abs(x) < Math.abs(y)) return; this.side = true; }
      const end = (x > 0 && !this.data.at) || (x < 0 && this.data.at >= this.data.list.length - 1);
      this.setData({ dx: Math.round(end ? x * 0.25 : x), held: true });
    },
    onUp() { const { dx } = this.data; this.from = null; if (this.side) this.turn(Math.abs(dx) < FAR ? 0 : dx < 0 ? 1 : -1); },
    onCancel() { this.from = null; this.turn(0); },
    onPrev() { this.turn(-1); },
    onNext() { this.turn(1); },
    onShut() { this.triggerEvent('shut'); },
    // 图取不到：只撤这一张，字照旧
    onLost(e) { const { i } = e.currentTarget.dataset; this.setData({ [`list[${Number(i)}].img`]: '' }); },
    noop() {},
  },
});
