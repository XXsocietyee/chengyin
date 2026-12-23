/* cubic-bezier(.2,.8,.3,1)：加成退回原位用的曲线，和原型同一条。在这里算，是因为每一样的起点都不一样，样式里写不出来 */
'use strict';
const B = (a, b, t) => 3 * a * t * (1 - t) * (1 - t) + 3 * b * t * t * (1 - t) + t * t * t;
const curve = (x1, y1, x2, y2) => u => { if (u <= 0) return 0; if (u >= 1) return 1; let lo = 0, hi = 1; for (let i = 0; i < 16; i++) { const m = (lo + hi) / 2; if (B(x1, x2, m) < u) lo = m; else hi = m; } return B(y1, y2, (lo + hi) / 2); };
/* home：网页回故事那条，按返回时缩回正文里用。index.wxss 的 .back 是同一条 */
module.exports = { back: curve(0.2, 0.8, 0.3, 1), home: curve(0.3, 0.7, 0.2, 1), BACK: 600, FADE: 200 };
