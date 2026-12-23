// 自测用的小组件：把截图工具支持的写法都用一遍。不是产品的一部分。
const base = require('../../../../pages/playrun/core/base-behavior.js');
const { pickCanvas, sizeCanvas } = require('../../../../pages/playrun/core/canvas.js');

const extra = Behavior({ data: { fromBehavior: 1 }, lifetimes: { attached() { this.order.push('behavior'); } }, methods: { hi() { return 'hi'; } } });
Component({
  behaviors: [base, extra],
  properties: { title: { type: String, value: '' } },
  data: { step: 0, list: [{ id: 'a', t: '门铃响了' }, { id: 'b', t: '灯灭了' }, { id: 'c', t: '有人来' }], picked: -1, x: 0, word: '', gone: false, sum: 0, deep: { a: { b: 1 } } },
  observers: {
    'step, picked'(a, b) { this.setData({ sum: a * 10 + b }); },
    'deep.**'() { this.deepN = (this.deepN || 0) + 1; },
    'run.n'(n) { this.lastN = n; },
  },
  lifetimes: {
    created() { this.order = ['created']; },
    attached() { this.order.push('attached'); this.t0 = Date.now(); },
    ready() {
      this.order.push('ready');
      if (!this.data.show) return;
      pickCanvas(this, '#cv').then((c) => {
        const k = sizeCanvas(c.canvas, c.w, c.h, wx.getWindowInfo().pixelRatio);
        this.size = [c.canvas.width, c.canvas.height];
        const g = c.canvas.getContext('2d');
        const draw = () => { g.setTransform(k, 0, 0, k, 0, 0); g.fillStyle = '#fc0'; g.fillRect(0, 0, Math.min(200, (Date.now() - this.t0) / 10), 60); c.canvas.requestAnimationFrame(draw); };
        draw();
      });
    },
    detached() { this.order.push('detached'); },
  },
  pageLifetimes: { show() { this.order.push('show'); } },
  methods: {
    onCard() { this.cardTaps = (this.cardTaps || 0) + 1; },
    onPick(e) { this.setData({ picked: e.detail.n }); },
    onPic(e) { this.pic = [e.detail.width, e.detail.height]; },
    onDown(e) { this.from = e.touches[0].clientX; },
    onMove(e) { this.moves = (this.moves || 0) + 1; this.setData({ x: e.touches[0].clientX - this.from }); },
    onUp() { this.fireFeel('drop'); },
    onWord(e) { this.setData({ word: e.detail.value }); },
    onMut() { this.muts = (this.muts || 0) + 1; },
    onGo(e) { this.went = e.currentTarget.dataset; this.setData({ step: this.data.step + 1 }); this.fireAct('roll', { at: 'start' }); },
    onGone() { this.goneAt = Date.now() - this.t0; },
    fade() { this.setData({ gone: true }); },
    later() { setTimeout(() => this.setData({ step: 5 }), 1000); },
    ask() { wx.chooseLocation({}); },
    badStyle() { this.setData({ word: 'x' }); },
    addOne() { this.setData({ 'list[3]': { id: 'd', t: '门开了' }, 'deep.a.b': 2 }); },
    swap() { const l = this.data.list; this.setData({ list: [l[2], l[0], l[1]] }); },
    lift() { this.setData({ step: 1 }); this.fireDone(); },
  },
});
