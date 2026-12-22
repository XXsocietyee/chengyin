// r17 L23 / c7-P2-3:持续定位中途失效要被发现(原来只注册 onLocationChange,失效后仍写「定位已开启」、距离冻住、nearNodeId 一直亮)。
//  · wx.onLocationChangeError(https://developers.weixin.qq.com/miniprogram/dev/api/location/wx.onLocationChangeError.html)
//  · 看门狗:最近一次读数超过 60 秒视为失效。失效 → gpsOk=false、清 _loc / nearNodeId;拒绝 / 手机定位关走原「怎么打开」引导。
//  · 新读数回来自动恢复。开局之后各站不需要定位,提示照实说。
const { failKind } = require('../../../utils/location/play-start.js');
const STALE_MS = 60000;
const isStale = (loc, now) => { const at = Number(loc && loc.capturedAt); return at > 0 && now - at > STALE_MS; };
function lostPatch(c) {
  return { gpsOk: false, gpsLowAcc: false, nearNodeId: null,
    gpsHint: '定位已断开 · ' + (!c.startNeeded ? '后续各站无需定位' : c.hasCodes ? '可扫码到达' : '到开阔处或重新开启定位') };
}
const methods = () => ({
  _startLocationHealth() {
    this._stopLocationHealth();
    if (wx.onLocationChangeError) { this._locErr = (e) => this._onLocationLost(e); wx.onLocationChangeError(this._locErr); }
    const t = this._locDog = setInterval(() => { if (this._watching && this.data.gpsOk && isStale(this._loc, Date.now())) this._onLocationLost(); }, 15000);
    if (t && t.unref) t.unref();   // node 单测不挂住进程;微信返回数字
  },
  _stopLocationHealth() {
    clearInterval(this._locDog); this._locDog = null;
    if (this._locErr && wx.offLocationChangeError) wx.offLocationChangeError(this._locErr);
    this._locErr = null;
  },
  _onLocationLost(err) {
    if (this._playDisposed || this._themeHidden || (!this.data.gpsOk && !this._loc)) return;
    this._loc = null;
    this.setData(lostPatch({ startNeeded: this._startLocationNeeded(), hasCodes: this._hasStationCodes() }));
    if (err && ['denied', 'off'].includes(failKind(err))) this._locationGuide(err);
  },
  _onLocationAlive() {
    if (!this.data.gpsOk && this._watching) this.setData({ gpsOk: true, gpsHint: Number(this.data.mode) === 1 ? '定位已开启 · 仅开局核验，后续各站无需定位' : '定位已开启' });
  },
});
module.exports = { methods, lostPatch, isStale, STALE_MS };
