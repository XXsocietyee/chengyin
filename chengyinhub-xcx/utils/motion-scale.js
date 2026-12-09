'use strict';
/* 慢放:globalData.motionScale × 时长 */
function motionScale() { try { const s = +getApp().globalData.motionScale; return s > 0 && s <= 50 ? s : 1; } catch (e) { return 1; } }
const ms = (d) => Math.round(d * motionScale());
module.exports = { motionScale, ms };
