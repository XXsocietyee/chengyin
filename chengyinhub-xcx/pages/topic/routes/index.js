// c1-P1-2:城市路线目录(只读)。入口:首页「本城全部路线」、票夹空状态「去找路线」。
// 与已下线的「城市合集」(F14c,pages/topic/catalog 仍只做旧分享卡重定向)不是一回事:这里只列本城公开主题。
const app = getApp();
const CR = require('../utils/city-routes.js');

Page({
  data: {
    statusBarHeight: app.globalData.statusBarHeight,
    navBarHeight: app.globalData.navBarHeight,
    city: '', list: [], total: 0, loading: true, error: '', more: false, loadingMore: false,
  },
  onLoad(options) {
    const city = CR.cityKey(decodeURIComponent((options && options.city) || '')) || '上海';
    this.setData({ city });
    this.load(1);
  },
  onUnload() { this._unloaded = true; },
  load(pageNum) {
    const page = Number(pageNum) || 1;
    const seq = (this._seq || 0) + 1; this._seq = seq;
    this.setData(page === 1 ? { loading: true, error: '' } : { loadingMore: true });
    app.sendRequest({
      url: '/api/topic/list', method: 'POST', auth: false, hideLoading: true,
      data: CR.query(this.data.city, page),
      success: (res) => {
        if (this._unloaded || seq !== this._seq) return;
        const rows = res && Number(res.code) === 200 && res.data && Array.isArray(res.data.rows) ? res.data.rows : null;
        if (!rows) { this.setData(page === 1 ? { loading: false, error: (res && res.msg) || '加载失败' } : { loadingMore: false }); return; }
        const next = CR.cards(rows);
        const list = page === 1 ? next : this.data.list.concat(next);
        const total = Number(res.data.total) || list.length;
        this._page = page;
        this.setData({ list, total, loading: false, loadingMore: false, more: list.length < total && rows.length >= CR.PAGE_SIZE });
      },
      fail: () => {
        if (this._unloaded || seq !== this._seq) return;
        this.setData(page === 1 ? { loading: false, error: '网络异常' } : { loadingMore: false });
      },
    });
  },
  retry() { this.load(1); },
  loadMore() { if (this.data.more && !this.data.loadingMore) this.load((this._page || 1) + 1); },
  openRoute(e) {
    const id = e.currentTarget.dataset.id;
    if (id != null) wx.navigateTo({ url: '/pages/topic/index/index?id=' + id });
  },
  goBack() { wx.navigateBack({ fail: () => wx.switchTab({ url: '/pages/index/index' }) }); },
});
