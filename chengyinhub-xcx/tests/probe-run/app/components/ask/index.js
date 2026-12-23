const QS = ['黑底', '错位', '会闪', '点不到'];

Component({
  data: { qs: QS.map((k) => ({ k })), bad: {}, any: false },
  methods: {
    pick(e) {
      const { k } = e.currentTarget.dataset;
      const bad = { ...this.data.bad, [k]: !this.data.bad[k] };
      this.setData({ bad, any: QS.some((q) => bad[q]) });
    },
    done() { this.triggerEvent('done', { text: QS.map((q) => `${q}${this.data.bad[q] ? '有' : '没有'}`).join('，') }); },
  },
});
