'use strict';
// 宠物看着你做连线题。句子和站位照搬原型 kinds/match/pet.js；句子里要叫名字写 {pet}。
// 一行一行对上时它不出来，只在没咬住和全部合上时出来。
module.exports = {
  ok: ['一次就全认对了！', '我连缝都找不着了。', '我在边上使劲来着。'],
  ok2: ['这回咬紧了。', '我就说它们认识。'],
  bad: ['它俩好像不熟。', '没咬住，再来。', '我还以为要成了。'],
  wait: { ok: 1.5, bad: 1.7 },
  // box = {low 最下面一行字的底边}。底下不够一颗头，就缩小了贴着底边；比 390 窄、或者连话都放不下（那格占到离底 28），就只露头不说话（tight，外壳按它把话收掉）
  // 气泡不折行，数字照网页 pet.css
  spot(area, box) {
    const left = box ? area.h - box.low : 99;
    if (left >= 46) return { right: 4, bottom: 0, by: 0.9, tight: false, bub: { bottom: 54, max: 999, pad: [8, 14] } };
    // 窄屏上话一来整张会往下让，字比报来的还低：头跟着往下缩，不压最后一行字
    return { right: 4, bottom: area.w < 390 ? Math.min(0, Math.round(left - 44)) : 0, by: 0.54, tight: left < 32 || !(area.w >= 390), bub: { right: 124, bottom: 50, max: 999, size: 23, lh: 1.2, pad: [8, 20] } };
  },
  // 欢呼完，转过身去看一眼合好的那一整张
  turn: { act: 'walkq', ms: 1300, after: { ok: 2.7, ok2: 1.8 } },
};
