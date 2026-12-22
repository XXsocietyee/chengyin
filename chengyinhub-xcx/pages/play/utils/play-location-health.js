// r17 L23 / c7-P2-3:持续定位中途失效(关掉手机定位 / 撤销授权 / 室内长时间无读数)要被发现。
// 原来只注册了 wx.onLocationChange,失效后屏上仍写「定位已开启」,「下一站 · Xm」冻住,nearNodeId 一直亮着。
//  · wx.onLocationChangeError:微信的持续定位失败回调(https://developers.weixin.qq.com/miniprogram/dev/api/location/wx.onLocationChangeError.html)
//  · 看门狗:最近一次读数超过 STALE_MS 视为失效(不依赖 error 回调是否触发)
// 失效后:gpsOk=false、清 _loc 与 nearNodeId、给一句提示;授权被拒 / 手机定位关时走原有「怎么打开」引导。
// 读数恢复时自动回到 gpsOk=true。开局之后各站不需要定位,提示里照实说。
const locStart = require('../../../utils/location/play-start.js');

const STALE_MS = 60000;
const TICK_MS = 15000;

function isStale(loc, now) {
  const at = Number(loc && loc.capturedAt);
  return Number.isFinite(at) && at > 0 && now - at > STALE_MS;
}

/** 失效时的 setData 补丁(纯函数,单测用) */
function lostPatch(ctx) {
  const c = ctx || {};
  const hint = !c.startNeeded ? '定位已断开 · 后续各站无需定位'
    : (c.hasCodes ? '定位已断开 · 可扫码到达' : '定位已断开 · 到开阔处或重新开启定位');
  return { gpsOk: false, gpsLowAcc: false, nearNodeId: null, gpsHint: hint };
}

function methods() {
  return {
    _startLocationHealth() {
      this._stopLocationHealth();
      if (typeof wx.onLocationChangeError === 'function') {
        this._locErrorHandler = (err) => this._onLocationLost(err);
        try { wx.onLocationChangeError(this._locErrorHandler); } catch (e) { this._locErrorHandler = null; }
      }
      this._locWatchdog = setInterval(() => {
        if (this._watching && this.data.gpsOk && isStale(this._loc, Date.now())) this._onLocationLost(null);
      }, TICK_MS);
    },
    _stopLocationHealth() {
      if (this._locWatchdog) { clearInterval(this._locWatchdog); this._locWatchdog = null; }
      if (this._locErrorHandler) {
        try { if (typeof wx.offLocationChangeError === 'function') wx.offLocationChangeError(this._locErrorHandler); } catch (e) {}
        this._locErrorHandler = null;
      }
    },
    _onLocationLost(err) {
      if (this._playDisposed || this._themeHidden) return;
      if (!this.data.gpsOk && !this._loc) return;
      this._loc = null;
      this.setData(lostPatch({ startNeeded: this._startLocationNeeded(), hasCodes: this._hasStationCodes() }));
      const kind = err ? locStart.failKind(err) : '';
      if (kind === 'denied' || kind === 'off') this._locationGuide(err);
    },
    /** 持续定位回调里调:失效后又有读数就恢复 */
    _onLocationAlive() {
      if (this.data.gpsOk || !this._watching) return;
      this.setData({ gpsOk: true, gpsHint: Number(this.data.mode) === 1 ? '定位已开启 · 仅开局核验，后续各站无需定位' : '定位已开启' });
    },
  };
}

module.exports = { methods, lostPatch, isStale, STALE_MS };
