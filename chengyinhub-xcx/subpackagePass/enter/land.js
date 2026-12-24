'use strict'
/** 落地：收掉以前 0.4 秒，天和地已经是掷骰屏那一张。宠物、骰子两边站在同一处，所以只把自己的天和地透开，它俩照画。
 *  t 走到哪，ms 整段多长，long 透开用多久，under() 底下那一屏开了多少毫秒（没开就不透；不给当早就开着）。给回天和地还剩几成 */
const CALM = 400
const ground = (t, ms, long, under) => { const e = (u) => { u = Math.min(1, Math.max(0, u)); return u * u * (3 - 2 * u) }; return 1 - e((t - (ms - CALM - long)) / long) * (under ? e((under() - 350) / 250) : 1) }
/** 镜头早一点停稳：从 a 起慢慢加快，原来 b 才到的地方 c 就到；a 以前、总长都不变 */
const soon = (t, a, b, c) => { if (t <= a) return t; if (t >= c) return b + t - c; const u = (t - a) / (c - a); return a + (c - a) * u + (b - c) * u * u }
module.exports = { CALM, ground, soon }
