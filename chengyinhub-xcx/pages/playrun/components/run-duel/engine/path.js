/* 一样东西飞过去的路线，四套主题四种走法：星尘绕半圈，纸片飘着落，末世一跳一跳，城市走直角。照搬原型 dice.js 的 PATH。
   入：走了几成 t、横竖一共多远；出：[横, 竖, 转多少度] */
'use strict';
const P = {
  stardust: (t, dx, dy) => { const e = t * t * (3 - 2 * t), a = Math.sin(e * Math.PI) * 46 * (dx < 0 ? 1 : -1); return [dx * e + a * 0.9, dy * e + a * 0.35, e * 200]; },
  paper: (t, dx, dy) => { const e = 1 - Math.pow(1 - t, 1.6); return [dx * e + Math.sin(t * 9) * 17 * (1 - t), dy * e - Math.sin(t * Math.PI) * 34, Math.sin(t * 9 + 1) * 34 * (1 - t)]; },
  survival: (t, dx, dy) => { const s = Math.min(3, Math.floor(t * 3 + 1e-6)), u = Math.min(1, (t * 3 - s) * 2.1), e = Math.min(1, (s + u * u * (3 - 2 * u)) / 3); return [dx * e, dy * e - Math.sin(Math.min(1, u) * Math.PI) * 26, 0]; },
  cyber: (t, dx, dy) => { const L = Math.abs(dx) + Math.abs(dy) || 1, k = Math.abs(dy) * 0.55 / L, m = k + Math.abs(dx) / L, e = t * t * 0.4 + t * 0.6; return e < k ? [0, dy * 0.55 * e / k, 0] : e < m ? [dx * (e - k) / (m - k), dy * 0.55, 0] : [dx, dy * (0.55 + 0.45 * (e - m) / (1 - m || 1)), 0]; }
};
module.exports = look => P[look] || P.stardust;
