const kit = require('../../lib/fontrun.js');

Page({
  data: { ...kit.data, copied: false },
  run: kit.run,
  async onReady() {
    wx.setKeepScreenOn({ keepScreenOn: true });
    const d = wx.getDeviceInfo();
    const a = wx.getAppBaseInfo();
    const head = `${d.brand} ${d.model}，${d.system}，微信 ${a.version}，基础库 ${a.SDKVersion}，这一页是 ${this.renderer}`;
    wx.removeStorageSync('font-web');
    const sky = await this.run('Skyline');
    this.head = `${head}\n${sky}`;
    this.setData({ step: 'next' });
  },
  next() { wx.navigateTo({ url: '/pages/fontweb/index' }); },
  onShow() {
    const web = wx.getStorageSync('font-web');
    if (this.head && web) { this.all = `${this.head}\n${web}`; this.setData({ step: 'end' }); }
  },
  copy() { wx.setClipboardData({ data: this.all, success: () => this.setData({ copied: true }) }); },
});
