'use strict'
/* 进场 · 城市：几个小算式，和网页同一套 */
const clamp = (x, a, b) => x < a ? a : x > b ? b : x, mix = (a, b, u) => a + (b - a) * u;
const sm = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
/* 干活的钟：连着干满 ms 毫秒就让一帧。返回的 tick 到点才真的等 */
const slicer = (rest, now, ms) => { let t = now(), max = 0, n = 0; const tick = () => { const d = now() - t; if (d < ms) return undefined; max = Math.max(max, d); n++; return Promise.resolve(rest()).then(() => { t = now(); }); }; tick.stat = () => ({ max: Math.max(max, now() - t), rests: n }); return tick; };
module.exports = { clamp, mix, sm, rng, slicer };
