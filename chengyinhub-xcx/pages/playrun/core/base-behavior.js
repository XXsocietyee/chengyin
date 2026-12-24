// 每个组件都带上：统一的属性和事件。组件自己不发网络请求。
module.exports = Behavior({
  properties: {
    show: { type: Boolean, value: false },
    look: { type: String, value: 'stardust' },
    pal: { type: String, value: 'default' },
    pet: { type: String, value: 'peng' },
    run: { type: Object, value: null },
    reduced: { type: Boolean, value: false },
    data: { type: Object, value: null },
  },
  methods: {
    fireDone(detail) {
      this.triggerEvent('done', detail || {});
    },
    fireAct(type, payload) {
      this.triggerEvent('act', { type, payload: payload || {} });
    },
    fireFeel(name, step) {
      this.triggerEvent('feel', step ? { name, step } : { name });
    },
  },
});
