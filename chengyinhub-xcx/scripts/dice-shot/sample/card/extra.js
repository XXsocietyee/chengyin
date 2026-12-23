module.exports = Behavior({ data: { fromBehavior: 1 }, lifetimes: { attached() { this.order.push('behavior'); } }, methods: { hi() { return 'hi'; } } });
