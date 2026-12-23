/* cubic-bezier(.2,.8,.3,1)：加成退回原位用的曲线，和原型同一条。在这里算，是因为每一样的起点都不一样，样式里写不出来 */
'use strict';
const B = (a, b, t) => 3 * a * t * (1 - t) * (1 - t) + 3 * b * t * t * (1 - t) + t * t * t;
function back(u) { if (u <= 0) return 0; if (u >= 1) return 1; let lo = 0, hi = 1; for (let i = 0; i < 16; i++) { const m = (lo + hi) / 2; if (B(0.2, 0.3, m) < u) lo = m; else hi = m; } return B(0.8, 1, (lo + hi) / 2); }
module.exports = { back };
