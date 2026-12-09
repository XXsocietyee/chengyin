'use strict';
/* 慢放调试:globalData.motionScale × 动效时长;线上恒 1。JS ms(d) / WXS data-ms / WXSS var(--ms) */
function motionScale() {
  let s = 1;
  try { const a = typeof getApp === 'function' ? getApp() : null; s = Number(a && a.globalData && a.globalData.motionScale); } catch (e) { s = 1; }
  return s > 0 && s <= 50 ? s : 1;
}
const ms = (d) => Math.round((Number(d) || 0) * motionScale());
function msStyle(s) { const v = s === undefined ? motionScale() : s; return v === 1 ? '' : '--ms:' + v + ';'; }
module.exports = { motionScale, ms, msStyle };
