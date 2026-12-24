/* cubic-bezier(.2,.8,.3,1)：加成退回原位用的曲线，和原型同一条。在这里算，是因为每一样的起点都不一样，样式里写不出来 */
'use strict';
const B = (a, b, t) => 3 * a * t * (1 - t) * (1 - t) + 3 * b * t * t * (1 - t) + t * t * t;
const curve = (x1, y1, x2, y2) => u => { if (u <= 0) return 0; if (u >= 1) return 1; let lo = 0, hi = 1; for (let i = 0; i < 16; i++) { const m = (lo + hi) / 2; if (B(x1, x2, m) < u) lo = m; else hi = m; } return B(y1, y2, (lo + hi) / 2); };
/* home：网页回故事那条，还在天上的那颗小图按返回时回去用。index.wxss 的 .back 是同一条。
   FLY：骰子缩回正文要多久，慢起慢停；OUT：别的淡掉要多久。照网页 dice.js 的 fly()、.dz.out。BACK：整件事总控等多久 */
const back = curve(0.2, 0.8, 0.3, 1), home = curve(0.3, 0.7, 0.2, 1), stroll = curve(0.45, 0.05, 0.35, 1), fall = curve(0, 0, 0.58, 1);   // fall：就是 ease-out
/* 停稳以后骰子外沿离屏边至少 24，EDGE 多留 2（靠边时透视把它拉宽一点）：骰子停哪儿都行，是镜头在 BRING 毫秒里把它带回来。和网页 proto/run/src/dice.js 的 keep、win.js 的 hold 是同一条公式、同一组数 */
const EDGE = 26, BRING = 360, RAD = 2.05;
/** 镜头想挪到 x、往前 z；骰子在 d 多远、往右 l（都从镜头原来的位置算）→ 最近的、不让它贴边的 x */
const keep = (W, f, d, l, z, x) => { const g = Math.max(4, d - z), m = W / 2 - EDGE - RAD * f / g; return Math.max(l - m * g / f, Math.min(l + m * g / f, x)); };
/** 推近 z 倍、盯着 x 的时候：盯哪儿才不会把骰子推到边上去 */
const aim = (W, x, z, a) => { if (z < 1.0005 || !a) return x; const need = k => { const l = x + (a.x - a.r - x) * k, r = x + (a.x + a.r - x) * k; return l < EDGE ? EDGE - l : r > W - EDGE ? W - EDGE - r : 0; }; return x - (need(z) - need(1)) / (z - 1); };
/* 你该扔的那个向上箭头。图 62 见方，画着的那一截在中心上 23、下 26。x 骰子正中，top 骰子头顶，foot 宠物脚底 → 从 y 升 go，缩成 k；地方不够就缩小，再不够就先不出来（骰子正自己抬起来的那一下）。
   两头各让 6，地方有多就放在正中，不留一头空。和网页 dice.js 的 arrow 同一条公式、同一组数 */
const arrow = (x, top, foot) => { const room = top - foot - 12, k = Math.min(1, (room - 4) / 49), off = k < 0.4; const go = Math.max(0, Math.min(56, room - 49 * k)); return { x, k: off ? 0.4 : k, y: top - 6 - 26 * k - Math.max(0, room - 49 * k - go) / 2, go, off }; };
/* stroll、HAND：收场时宠物走回右下角、边走边变小。和网页 dice.js 的 hand() 同一条、同一个数；最后 60 毫秒站住 */
module.exports = { arrow, back, home, stroll, fall, HAND: 620, BACK: 600, FLY: 420, OUT: 400, FADE: 200, keep, aim, EDGE, BRING };
