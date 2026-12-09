'use strict';
/* 慢放调试:getApp().globalData.motionScale(默认 1)乘到弹层 / 按压时长上;线上恒为 1。
 * JS 用 ms(d);WXS 读宿主 data-ms;WXSS 用 calc(.3s * var(--ms, 1)),宿主 style="{{msStyle}}"。 */
function motionScale() {
  let s = 1;
  try { const a = typeof getApp === 'function' ? getApp() : null; s = Number(a && a.globalData && a.globalData.motionScale); } catch (e) { s = 1; }
  return s > 0 && s <= 50 ? s : 1;
}
const ms = (d) => Math.round((Number(d) || 0) * motionScale());
function msStyle(s) { const v = s === undefined ? motionScale() : s; return v === 1 ? '' : '--ms:' + v + ';'; }
module.exports = { motionScale, ms, msStyle };
