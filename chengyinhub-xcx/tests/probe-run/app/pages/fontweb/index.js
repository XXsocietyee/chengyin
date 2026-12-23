const kit = require('../../lib/fontrun.js');

Page({
  data: { ...kit.data },
  run: kit.run,
  async onReady() {
    wx.setStorageSync('font-web', await this.run('普通页面'));
    this.setData({ step: 'next' });
  },
  next() { wx.navigateBack(); },
});
