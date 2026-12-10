const app = getApp()
const i18n = require('../../utils/i18n.js')
i18n.register('address', require('./i18n/address.js'))
const tr = (key) => i18n.t('address', key)

function requestErrorMessage(res, fallback) {
  return app.getRequestErrorMessage ? app.getRequestErrorMessage(res, fallback) : fallback;
}

// 0 / 空号不是账号。换号才重拉；同一次登录里的普通返回不因此重拉。
function accountKey() {
  const id = app.getUserID && app.getUserID();
  if (id == null || id === '' || id === 0 || id === '0') return '';
  return String(id);
}

Page({
  /**
   * 页面的初始数据
   */
  data: {
    // ⚠️ 别删:secondary-nav-migration-contract 门禁要求「迁到共享 cy-nav-bar 的二级页」
    // data 里必须落 statusBarHeight/navBarHeight,即使本页已不再用它们手算 spacer 高度
    // (cy-page-title 的 safeTop 自己算了一份)。
    statusBarHeight: (app.globalData || {}).statusBarHeight || 20,
    navBarHeight: (app.globalData || {}).navBarHeight || 44,
    list: [], // 地址列表数据
    loadState: 'loading', // loading | ready | error
    loadErrorMsg: '',
    refreshing: false,
    deletingIds: {},
  },

  /**
   * 生命周期函数--监听页面加载
   */
  onLoad(options) {
    i18n.attach(this, 'address');
    this._listDirty = false;
    this._listOwner = accountKey();
    this.getList();
  },

  /**
   * 生命周期函数--监听页面显示
   * 取消返回保留当前行。真保存过(addressAdded)或换了账号才重拉(L10-189)。
   * 删除在成功回调里直接 getList。换账号先清掉上一账号的行。
   */
  onShow() {
    const owner = accountKey();
    if (this._listOwner !== owner) {
      this._listOwner = owner;
      this._listDirty = false;
      this.setData({
        list: [],
        loadState: 'loading',
        loadErrorMsg: '',
        refreshing: false,
        deletingIds: {},
      });
      this.getList();
      return;
    }
    if (!this._listDirty) return;
    this._listDirty = false;
    this.getList();
  },

  _openAddressForm: function (url) {
    const that = this;
    wx.navigateTo({
      url: url,
      events: { addressAdded: function () { that._listDirty = true; } }
    });
  },

  goAddAddress: function () {
    this._openAddressForm('/pages/addressinfo/addressinfo');
  },

  /**
   * 获取地址列表
   */
  getList: function (fromPullDown) {
    var that = this;
    const stopPullAfterComplete = fromPullDown === true;
    const generation = (this._listGeneration || 0) + 1;
    this._listGeneration = generation;
    if (this._listTask && typeof this._listTask.abort === 'function') this._listTask.abort();
    const hasSnapshot = that.data.loadState === 'ready';
    const finishLoadError = function (res, fallback) {
      const message = requestErrorMessage(res, fallback);
      if (hasSnapshot) {
        that.setData({
          loadState: 'ready',
          loadErrorMsg: '',
          refreshing: false,
        });
        return;
      }
      that.setData({
        list: [],
        loadState: 'error',
        loadErrorMsg: message,
        refreshing: false,
      });
    };
    that.setData({
      loadState: hasSnapshot ? 'ready' : 'loading',
      loadErrorMsg: '',
      refreshing: hasSnapshot,
    });
    this._listTask = app.sendRequest({
      hideLoading: true,
      silentError: true,
      url: '/api/user/address/list',
      method: "POST",
      data: {},
      success: function (res) {
        if (generation !== that._listGeneration) return;
        const rows = res && res.data && res.data.rows;
        if (res && res.code == "200" && Array.isArray(rows)) {
          that.setData({
            list: rows,
            loadState: 'ready',
            loadErrorMsg: '',
            refreshing: false,
          })
        } else {
          finishLoadError(res, tr('loadFail'));
        }
      },
      fail: function (res) {
        if (generation !== that._listGeneration) return;
        finishLoadError(res, tr('netFail'));
      },
      successStatusAbnormal: function (res) {
        if (generation !== that._listGeneration) return;
        finishLoadError(res, tr('serviceFail'));
      },
      complete: function () {
        if (generation !== that._listGeneration) return;
        that._listTask = null;
        if (stopPullAfterComplete && typeof wx.stopPullDownRefresh === 'function') wx.stopPullDownRefresh();
      }
    })
  },

  // 栈首页(深链/直达)时 navigateBack 会失败。caller(报名页)必须带 mode 参数,盲跳会进错态,
  // 故兜底落到无参且必达的 member tab,而不是做一个点了不动的死箭头。
  onBack: function () {
    wx.navigateBack({ fail() { wx.switchTab({ url: '/pages/member/index/index' }); } });
  },

  selectAddress: function (e) {
    const address = e.currentTarget.dataset.address;
    if (!address) return;
    const eventChannel = this.getOpenerEventChannel && this.getOpenerEventChannel();
    if (eventChannel && eventChannel.emit) {
      eventChannel.emit('addressSelected', {
        address: address
      });
    }
    this.onBack();
  },

  goEditAddress: function (e) {
    const id = e.currentTarget.dataset.id;
    if (!id) return;
    this._openAddressForm('/pages/addressinfo/addressinfo?id=' + id);
  },

  /**
   * 删除地址
   */
  deleteAddress: function (e) {
    const id = e.currentTarget.dataset.id;
    
    // 三段式第一段:确认。文案(含「此操作不可撤销」)在 utils/danger-actions.js。
    const dc = this.selectComponent && this.selectComponent('#dc');
    if (dc) dc.open('address.delete', { id: id });
  },

  /** 三段式第二段:用户在确认弹窗里点了「删除地址」才真的发请求。 */
  onConfirmDeleteAddress: function (e) {
    this._deleteAddress(e.detail.params.id);
  },

  /**
   * 执行删除地址请求
   */
  _deleteAddress: function (id) {
    const that = this;
    if (!id || this.data.deletingIds[id]) return;
    const deletingIds = Object.assign({}, this.data.deletingIds, { [id]: true });
    this.setData({ deletingIds: deletingIds });
    const dc = this.selectComponent && this.selectComponent('#dc');
    if (dc) dc.busyOn();
    const task = app.sendRequest({
      url: '/api/user/address/delete',
      method: "POST",
      data: { id: id },
      success: function (res) {
        if (res.code == "200") {
          // 三段式第三段:结果确认卡取代原来一闪而过的 toast
          if (dc) dc.done();
          // 重新获取列表
          that.getList();
        } else {
          if (dc) dc.failed(res.msg || tr('deleteFail'));
        }
      },
      fail: function (res) {
        if (dc) dc.failed(tr('deleteNetFail'));
      },
      complete: function () {
        const next = Object.assign({}, that.data.deletingIds);
        delete next[id];
        that.setData({ deletingIds: next });
        delete that._writeTasks['delete:' + id];
      }
    });
    this._writeTasks = this._writeTasks || {};
    this._writeTasks['delete:' + id] = task;
  },

  // 其他生命周期函数保持不变...
  onReady() {},
  onHide() {},
  onUnload() {
    this._listGeneration = (this._listGeneration || 0) + 1;
    if (this._listTask && typeof this._listTask.abort === 'function') this._listTask.abort();
    Object.keys(this._writeTasks || {}).forEach(key => {
      const task = this._writeTasks[key];
      if (task && typeof task.abort === 'function') task.abort();
    });
    this._writeTasks = {};
  },
  onPullDownRefresh() {
    this.getList(true);
  },
  onReachBottom() {},
})
