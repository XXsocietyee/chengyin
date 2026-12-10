// 分包占位页:微信要求每个分包至少一页,否则 preloadRule 找不到 subpackagePlaykit。
// 本分包只放玩法组件,没有任何入口指向这一页。
// A-07(12-01 验收):误入时 onLoad 直接 reLaunch 在 DevTools 里停在全黑页、无路可回;
// 改为原地画标准错误态,由用户点「返回」离开(有上一页回上一页,栈底回首页)。
const { attach } = require('../../../utils/i18n.js');
const I18N_NS = require('../i18n/playkit.js');
Page({
  onLoad() {
    attach(this, I18N_NS);
  },
  onBack() {
    if (getCurrentPages().length > 1) {
      wx.navigateBack({ delta: 1, fail: () => wx.reLaunch({ url: '/pages/index/index' }) });
      return;
    }
    wx.reLaunch({ url: '/pages/index/index' });
  },
});
