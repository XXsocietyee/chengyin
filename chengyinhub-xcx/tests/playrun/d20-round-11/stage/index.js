// 走整局用的小台子：只放真的 run-stage，把它说的话记下来。不进产品。
Component({
  properties: { show: Boolean, look: String, pal: String, pet: String, reduced: Boolean, run: Object, data: Object },
  data: { page: { ending: { name: '最后一件失物' } } },
  lifetimes: { attached() { this.said = []; globalThis.HOST = this; } },
  methods: {
    stage() { return this.selectComponent('#stage'); },
    onPage(e) { this.said.push(e.detail.type); },
    onView(e) { this.said.push('view ' + e.detail.scene + (e.detail.step ? '/' + e.detail.step : '')); },
    onRun() {},
  },
});
