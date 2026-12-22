'use strict';
const config = require('../../utils/config.js');
const games = require('./games.js');

// web-view 铺满整页、盖在所有组件之上,且无视 navigationStyle custom:出口就是原生导航栏的返回。
// 一页只能有一个 web-view;它的 postMessage 只在返回 / 销毁 / 分享 / 复制链接时送达,所以这里不接任何实时桥。
Page({
  data: { state: 'off', src: '' },

  onLoad(query) {
    const r = games.resolve(config.gamesWebBase, query && query.g);
    this.setData({ state: r.state, src: r.src });
    if (r.title) wx.setNavigationBarTitle({ title: r.title });
  },

  onWebError() {
    this.setData({ state: 'error' });
  },

  retry() {
    if (this.data.src) this.setData({ state: 'ready' });
  },

  goBack() {
    wx.navigateBack({ delta: 1, fail() { wx.reLaunch({ url: '/pages/index/index' }); } });
  },
});
