'use strict';
// 选字时宠物说的话和站的地方，照搬原型 kinds/spell/pet.js。
// 下半截是字块，手马上要去换字，所以答错时不从底边探头，站到字块盘的上沿，在匾和字块之间那条空墙上。
const { tray } = require('./model.js');

module.exports = {
  ok: ['一笔都没差。', '接上了！', '这几个字我会念。'],
  ok2: ['这下顺眼了。', '早该是它。'],
  bad: ['好像差了一笔。', '看着有点别扭。', '我认字也不多。'],
  wait: { ok: 0.64, bad: 0.52 },
  /** area 是题组件的 area；box = { H 屏幕高, n 候选字个数 } */
  spot(area, box) {
    const L = tray((box && box.n) || 8, area), H = (box && box.H) || area.h;
    return { right: Math.round(area.w - (L.x + L.w) - 8), bottom: Math.round(H - L.y - 1), by: 0.44 };
  },
};
