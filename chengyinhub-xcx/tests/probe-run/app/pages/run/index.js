const runner = require('../../lib/runner');

Page({
  ...runner,
  async onLoad() {
    this.read();
    await this.runSuite();
    wx.navigateBack();
  },
});
