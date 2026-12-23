Component({
  options: { multipleSlots: true },
  externalClasses: ['chip-class'],
  properties: { label: String, hot: { type: Boolean, value: false }, n: { type: Number, value: 0, observer(v, old) { this.seen = [old, v]; } } },
  methods: {
    pick() { this.triggerEvent('pick', { n: this.data.n }); },
    seenN() { return this.seen; },
  },
});
