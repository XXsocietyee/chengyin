Page({
  onLoad() { wx.removeStorageSync('probe-web'); },
  hit(e) { this.hits = e.detail.n; },
  rolled() { this.rolls = (this.rolls || 0) + 1; },
  dead() { this.noCanvas = true; },
  done(e) {
    wx.setStorageSync('probe-web', `${this.noCanvas ? '画布没出来；' : ''}${e.detail.text}；这一页是 ${this.renderer}；「点我」点到 ${this.hits || 0} 次，甩了 ${this.rolls || 0} 次`);
    wx.navigateBack();
  },
});
