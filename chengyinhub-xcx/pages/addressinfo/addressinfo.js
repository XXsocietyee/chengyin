const toast = require('../../utils/toast.js');
const app = getApp()
const i18n = require('../../utils/i18n.js');
i18n.register('addressinfo', require('./i18n/addressinfo.js'));
const tr = (key) => i18n.t('addressinfo', key);
const { isValidMobile, deriveCanSubmit } = require('../../utils/form-state.js')

function isAddressPayload(address) {
  return !!address && typeof address === 'object' && !Array.isArray(address)
    && typeof address.fullName === 'string'
    && typeof address.mobilePhone === 'string'
    && (address.province == null || typeof address.province === 'string')
    && (address.detailAddress == null || typeof address.detailAddress === 'string');
}

Page({
  /**
   * 页面的初始数据
   */
  data: {
    fieldErrors: { fullName: '', mobilePhone: '' },
    // 自定义导航:顶栏高度 = 状态栏 + 导航条,页面自留同高占位,内容不被顶栏压住
    statusBarHeight: (app.globalData || {}).statusBarHeight || 20,
    navBarHeight: (app.globalData || {}).navBarHeight || 44,
    form: {
      id: '', // 地址ID，编辑时使用
      fullName: '', // 姓名
      mobilePhone: '', // 手机号
      province: '', // 省市区
      detailAddress: '', // 详细地址
      isDefault: 0 // 是否默认地址
    },
    boundPhone: '', // 账号绑定的微信手机号;有就只读、随参与人保存(第十二轮 k8 N12)
    // L10-188(业主 2026-11-24 默认项 A):编辑已有参与人且其本身有手机号时,保留原号、可自己改;不再被账号绑定号悄悄覆盖
    ownPhone: false,
    canSubmit: false,
    saving: false,
    bootstrapping: false,
    bootstrapError: '',
    bootstrapErrorKind: 'network',
    bootstrapErrorSub: '',
    saveError: '',
    saveSucceeded: false,
    saveSteps: [tr('save')]
  },

  /**
   * 生命周期函数--监听页面加载
   */
  onLoad(options) {
    i18n.attach(this, 'addressinfo', { onLang: () => this.setData({ saveSteps: [tr('save')] }) });
    this.setData({ saveSteps: [tr('save')] });
    this.loadBoundPhone();
    // 判断是编辑还是新增
    if (options.id) {
      this.setData({
        'form.id': options.id,
        bootstrapping: true
      });
      this.getAddressInfo(options.id);
    }
  },

  // 第十二轮 k8 N12:建单用的是账号绑定的微信手机号(通行证结算读 /api/user/info),
  // 这里不再让玩家另填一个会被忽略的号;没绑过才保留手填(报名页仍读参与人手机号)。
  loadBoundPhone: function () {
    const that = this;
    app.sendRequest({
      hideLoading: true, autoErrorToast: false,
      url: '/api/user/info', method: 'POST', data: { member_id: app.getUserID && app.getUserID() },
      success: function (res) {
        const d = res && res.code == '200' && res.data && typeof res.data === 'object' ? res.data : null;
        const phone = d ? String(d.phone || d.mobilePhone || '').trim() : '';
        if (!isValidMobile(phone)) return;
        if (that.data.ownPhone) { that.setData({ boundPhone: phone }); return; }
        that.setData({ boundPhone: phone, 'form.mobilePhone': phone, 'fieldErrors.mobilePhone': '' },
          () => that.refreshSubmitState());
      }
    });
  },

  // 栈首页(深链/直达)时 navigateBack 会失败;不兜底就是个点了不动的死箭头。
  // 回落到无参可达的参与人列表(三处真实 caller 都带参数,不能盲跳回 caller)。
  // redirectTo 而非 navigateTo:兜底不该把页面栈越堆越深。
  onBack: function () {
    wx.navigateBack({ fail() { wx.redirectTo({ url: '/pages/address/address' }); } });
  },

  /**
   * 获取地址详情
   */
  getAddressInfo: function (id) {
    if (this._bootstrapLoading) return;
    this._bootstrapLoading = true;
    const that = this;
    this.setData({
      bootstrapping: true,
      bootstrapError: '',
      bootstrapErrorSub: ''
    });

    this._bootstrapTask = app.sendRequest({
      url: '/api/user/address/info',
      autoErrorToast: false,   // 失败一律落 bootstrapError → auto-back 半屏讲原因,不再叠 toast
      method: "POST",
      data: { id: id },
      success: function (res) {
        that._bootstrapLoading = false;
        that._bootstrapTask = null;
        if (res.code == "200" && isAddressPayload(res.data)) {
          const address = res.data;
          const ownPhone = isValidMobile(String(address.mobilePhone || '').trim());
          that.setData({
            ownPhone,
            'form.fullName': address.fullName,
            'form.mobilePhone': ownPhone ? address.mobilePhone : (that.data.boundPhone || address.mobilePhone),
            'form.province': address.province || '',
            'form.detailAddress': address.detailAddress || '',
            'form.isDefault': address.isDefault || 0,
            bootstrapping: false,
            bootstrapError: '',
            bootstrapErrorSub: ''
          }, () => that.refreshSubmitState());
        } else {
          that.setData({
            bootstrapping: false,
            bootstrapError: tr('unavailable'),
            bootstrapErrorKind: 'data',
            bootstrapErrorSub: res.code == "200"
              ? tr('incomplete')
              : app.getRequestErrorMessage(res, tr('loadFail'))
          });
        }
      },
      fail: function (res) {
        that._bootstrapLoading = false;
        that._bootstrapTask = null;
        that.setData({
          bootstrapping: false,
          bootstrapError: tr('offline'),
          bootstrapErrorKind: 'network',
          bootstrapErrorSub: ''
        });
      }
    });
  },

  retryBootstrap: function () {
    if (this.data.form.id) this.getAddressInfo(this.data.form.id);
  },

  /**
   * 输入框变化
   */
  onInputChange: function (e) {
    const field = e.currentTarget.dataset.field;
    const value = e.detail.value;
    
    this.setData({
      [`form.${field}`]: value,
      [`fieldErrors.${field}`]: ''
    }, () => this.refreshSubmitState());
  },

  refreshSubmitState: function () {
    const form = this.data.form;
    const fullName = typeof form.fullName === 'string' ? form.fullName : '';
    const mobilePhone = typeof form.mobilePhone === 'string' ? form.mobilePhone : '';
    const canSubmit = deriveCanSubmit([
      !!fullName.trim(),
      isValidMobile(mobilePhone.trim())
    ]) && !this.data.saving;
    if (canSubmit !== this.data.canSubmit) this.setData({ canSubmit: canSubmit });
  },

  // 置灰的「保存参与人信息」被点 → 报第一条没交的必填(报名链路的最后一屏,别静默)。
  onSaveDisabledTap: function () {
    // 第四轮(业主):问题写在对应字段下方红字,不再弹提示。
    this.validateForm(this.data.form);
  },

  /**
   * 保存地址
   */
  saveAddress: function () {
    const that = this;
    const form = this.data.form;
    if (this.data.saving || this._saveSucceeded) return;
    
    // 表单验证
    if (!this.validateForm(form)) {
      return;
    }
    
    if (!form.id && !this._addressRequestId) {
      this._addressRequestId = 'address_' + Date.now() + '_' + Math.random().toString(36).slice(2, 10);
    }
    this.setData({ saving: true, canSubmit: false, saveError: '', saveSucceeded: false });
    this._saveTask = app.sendRequest({
      url:  '/api/user/address/action',
      method: "POST",
      data: Object.assign({}, form, { requestId: this._addressRequestId || '' }),
      success: function (res) {
        if (res.code == "200") {
          that._saveSucceeded = true;
          that._addressRequestId = null;
          that.setData({ saving: false, canSubmit: false, saveError: '', saveSucceeded: true });
          toast.success(tr('saved'), { duration: 1500 });

          const savedAddress = Object.assign({}, form, {
            id: (res.data && (res.data.id || res.data.addressId)) || form.id || '',
            address: form.detailAddress
          });
          const eventChannel = that.getOpenerEventChannel && that.getOpenerEventChannel();
          if (eventChannel && eventChannel.emit) {
            eventChannel.emit('addressAdded', {
              address: savedAddress
            });
          }
          
          // 返回上一页
          that._leaveTimer = setTimeout(() => {
            wx.navigateBack({
              fail() {
                // 深链/扫码直达时可能只有一层页面栈；此时保存已成功，
                // 必须去可达列表，不能让用户留在永久 saving 的表单上。
                wx.redirectTo({
                  url: '/pages/address/address',
                  fail() {
                    wx.reLaunch({
                      url: '/pages/address/address',
                      fail() {
                        that.setData({ saving: false, canSubmit: false });
                        toast(tr('savedGoList'));
                      }
                    });
                  }
                });
              }
            });
          }, 1500);
        } else {
          that.setData({
            saveError: app.getRequestErrorMessage(res, tr('saveFail'))
          });
        }
      },
      fail: function (res) {
        that.setData({ saveError: tr('saveOffline') });
      },
      complete: function () {
        that._saveTask = null;
        if (!that._saveSucceeded) {
          that.setData({ saving: false }, () => that.refreshSubmitState());
        }
      }
    });
  },

  /**
   * 表单验证
   */
  validateForm: function (form) {
    const fullName = typeof form.fullName === 'string' ? form.fullName : '';
    const mobilePhone = typeof form.mobilePhone === 'string' ? form.mobilePhone : '';
    // 第四轮(业主:输入问题只在字段下方红字说):两栏各自报,不再弹提示。
    const fieldErrors = {
      fullName: fullName.trim() === '' ? tr('nameRequired') : '',
      mobilePhone: mobilePhone.trim() === '' ? tr('phoneRequired')
        : (isValidMobile(mobilePhone.trim()) ? '' : tr('phoneInvalid')),
    };
    this.setData({ fieldErrors });
    return !fieldErrors.fullName && !fieldErrors.mobilePhone;
  },

  /**
   * 生命周期函数--监听页面卸载
   */
  onUnload() {
    if (this._bootstrapTask && typeof this._bootstrapTask.abort === 'function') this._bootstrapTask.abort();
    if (this._saveTask && typeof this._saveTask.abort === 'function') this._saveTask.abort();
    if (this._leaveTimer) clearTimeout(this._leaveTimer);
  },

});
