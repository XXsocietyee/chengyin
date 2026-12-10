const toast = require('../../../utils/toast.js');
const app = getApp();
// 视角身份复用 identity-policy(与 pages/shezhi/shezhi.js 同源),不自造判断
const policy = require('../../../utils/identity/identity-policy.js');
const merchantTheme = require('../../../utils/merchant-theme.js');
const aigcLabel = require('../../../utils/aigc-label.js');
const i18n = require('../../../utils/i18n.js');
i18n.register('settingsMore', require('../i18n/settings-more.js'));
const tr = (key, params) => i18n.t('settingsMore', key, params);

function getRuntimeVersion() {
  try {
    const accountInfo = wx.getAccountInfoSync();
    return (accountInfo && accountInfo.miniProgram && accountInfo.miniProgram.version) || tr('devVersion');
  } catch (error) {
    return tr('devVersion');
  }
}

Page({
  data: {
    statusBarHeight: app.globalData.statusBarHeight || 20,
    navBarHeight: app.globalData.navBarHeight || 44,
    version: '',
    showAgreementSheet: false,
    // 关于页是共享页(商家也从设置进来),主题必须显式两分
    isMerchantView: false,
    aigcFilingNo: '',
  },

  onLoad() {
    i18n.attach(this, 'settingsMore');
    this.setData({ version: getRuntimeVersion() });
    this.syncViewTheme();
  },

  onShow() {
    this.syncViewTheme();
    this.setData({ aigcFilingNo: aigcLabel.filingNo(app) });
  },
  onHide() { merchantTheme.merchantPageRestore(); },
  onUnload() { merchantTheme.merchantPageRestore(); },

  syncViewTheme() {
    const isMerchantView = policy.isMerchantView({
      role: wx.getStorageSync('role'),
      userType: wx.getStorageSync('user_type'),
      debugView: wx.getStorageSync('debug_user_view'),
    });
    this.setData({ isMerchantView });
    if (isMerchantView) merchantTheme.merchantPageShow();
    else merchantTheme.merchantPageRestore();
  },

  onBack() {
    wx.navigateBack({
      fail() { wx.redirectTo({ url: '/pages/shezhi/shezhi' }); },
    });
  },

  copyAttributionLink(e) {
    const link = (e.currentTarget.dataset || {}).link;
    if (!link) return;
    wx.setClipboardData({
      data: link,
      success() { toast(tr('sourceCopied')); },
      fail() { toast(tr('copyFail')); },
    });
  },

  openAgreement() {
    this.setData({ showAgreementSheet: true });
  },

  // OR-040:关于页直达微信官方《用户隐私保护指引》
  openPrivacyContract() {
    wx.openPrivacyContract({
      fail() {
        toast(tr('privacyUnavailable'));
      },
    });
  },

  closeAgreement() {
    this.setData({ showAgreementSheet: false });
  },

});
