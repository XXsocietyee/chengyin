'use strict';
// 安卓从屏幕边上往里划就是「返回」，小程序关不掉（真机 43、40 起手会退出去，75 起不会）。
// 开了掷骰的题：要往右划、描、擦、拖的，起手的地方离左边至少 SAFE；要往左的，离右边也一样。按点算，不按屏宽缩。
// 320 那么窄、放不下的题才退到 TIGHT。没开掷骰的一律 0，照原来排。
const SAFE = 76, TIGHT = 64;
const lead = (w, dice, tight) => (dice === false ? 0 : tight && w < 350 ? TIGHT : SAFE);
module.exports = { lead, SAFE, TIGHT };
