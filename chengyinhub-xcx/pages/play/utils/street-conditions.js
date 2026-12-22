'use strict';
// r17-L33 街面条件(高楼间弱 4G / 地下通道与地铁断网 / 15% 电量)。
//  · 已经在屏上的路线,后台重读(切后台 ≥60 秒回来、写后回读)因断网 / 超时失败时,保留上一次成功的内容,不再整页换成「加载失败」;
//    联网后自动再读一次(只读,不重发任何写请求)。首屏加载失败照旧落错误态。
//  · 低电量(≤20% 且没在充电)时不开陀螺仪倾斜(阅读面视差),省传感器电量;到达、定位、计时都不受影响。
// iOS 同口径:PlayExperienceCoordinator.load 离线保留上次读数(showsLastGoodRead),SessionBackgroundLocationTracker 低电量降精度。
const cyToast = require('../../../utils/toast.js');

const LOW_BATTERY = 20;

/** 重读失败要不要保留屏上的路线:只认连接层失败(没送到 / 超时),且屏上已有路线、不在错误态 */
function keepsShownRoute(res, data) {
  return !!(res && res.netFail && data && !data.emptyTip && (data.nodes || []).length);
}

function lowBattery(info) {
  const level = Number(info && info.level);
  return Number.isFinite(level) && level > 0 && level <= LOW_BATTERY && !(info && info.isCharging);
}

const methods = {
  _keepShownOnNetFail(res) {
    if (!keepsShownRoute(res, this.data)) return false;
    this._netReload = true;
    if (this.data.loading) this.setData({ loading: false });
    cyToast('当前离线，内容可能不是最新的');
    return true;
  },
  /** 订阅网络状态的回调里调:恢复联网且有挂着的重读就补一次 */
  _netBack(off) {
    if (off || !this._netReload || this._themeHidden) return;
    this._netReload = false;
    this.loadData(false);
  },
  _readBattery() {
    if (typeof wx === 'undefined' || typeof wx.getBatteryInfo !== 'function') return;
    wx.getBatteryInfo({ success: (r) => { this._lowBat = lowBattery(r); if (this._lowBat) this._tiltStop(); }, fail() {} });
  },
};

module.exports = { keepsShownRoute, lowBattery, methods, LOW_BATTERY };
