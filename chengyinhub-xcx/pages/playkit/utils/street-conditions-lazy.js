'use strict';
// r17-L33 街面条件里不需要同步的两件(游玩页 street-conditions.js 经 play-lazy.js 按需载入):联网后补读一次(只读)、低电量不开陀螺仪倾斜。
const LOW_BATTERY = 20;
function lowBattery(info) {
  const level = Number(info && info.level);
  return Number.isFinite(level) && level > 0 && level <= LOW_BATTERY && !(info && info.isCharging);
}

function methods() {
  return {
  /** 订阅网络状态的回调里调:恢复联网且有挂着的重读就补一次 */
  _netBack(off) {
    if (!off && !this._playDisposed && this.data?.dice?.on && !this.data.carol) {
      if (this.data.cast?.missingFaces) this.setData({ 'cast.missingFaces': null });
      if (this.data.themeBackpackOpen) this.selectComponent?.('#tb-sheet')?.reloadArt?.();
    }
    if (!off && !this._playDisposed && this.data?.dice?.on && !this.data.carol && this._picOff) {
      // 断网折起的图等原图已取到才露出来。换章、退出后的回包不能写回旧位置。
      for (const key in this._picOff) if (this._picOff[key] === 2) delete this._picOff[key];
      (this.data.chapterParas || []).forEach(({ pic, url }, i) => {
        if (!pic?.gone || !url || typeof wx.getImageInfo !== 'function') return;
        wx.getImageInfo({ src: url, success: ({ path }) => {
          if (!path || this._playDisposed || this._playLeft || this.data.chapterParas?.[i]?.pic !== pic || !pic.gone) return;
          this.setData({ ['chapterParas[' + i + '].pic']: { ...pic, src: path, gone: false } }, () => this._dicePicLink());
        } });
      });
    }
    if (off || !this._netReload || this._themeHidden) return;
    this._netReload = false;
    this.loadData(false);
  },
  _readBattery() {
    if (typeof wx === 'undefined' || typeof wx.getBatteryInfo !== 'function') return;
    wx.getBatteryInfo({ success: (r) => { this._lowBat = lowBattery(r); if (this._lowBat) this._tiltStop(); }, fail() {} });
  },
  };
}

module.exports = { methods, lowBattery };
