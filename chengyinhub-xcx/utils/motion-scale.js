'use strict';
/* 慢放:globalData.motionScale × 时长 */
function motionScale() {
  let s = 1;
  try { const a = typeof getApp === 'function' ? getApp() : null; s = Number(a && a.globalData && a.globalData.motionScale); } catch (e) { s = 1; }
  return s > 0 && s <= 50 ? s : 1;
}
const ms = (d) => Math.round((Number(d) || 0) * motionScale());
module.exports = { motionScale, ms };
