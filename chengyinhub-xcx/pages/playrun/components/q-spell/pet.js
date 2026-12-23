'use strict';
// 选字时宠物说的话和站的地方，照搬原型 kinds/spell/pet.js。
// 下半截是字块，手马上要去换字，所以答错时不从底边探头，站到字块盘的上沿，在匾和字块之间那条空墙上。
const { tray } = require('./model.js');

module.exports = {
  ok: ['一笔都没差。', '接上了！', '这几个字我会念。'],
  ok2: ['这下顺眼了。', '早该是它。'],
  bad: ['好像差了一笔。', '看着有点别扭。', '我认字也不多。'],
  wait: { ok: 0.64, bad: 0.52 },
  // 答错这样来（原型 kinds/spell/kind.css 末三行）：站着从右边 x px 外滑进来，说完再滑出去，不从底下探头（drop 0）。毫秒、px，外壳接
  slide: { x: 260, drop: 0, in: 500, inEase: [0.3, 0.9, 0.4, 1], out: 450, outEase: [0.5, 0, 0.8, 0.6], act: 'sad', actMs: 2800, hold: 2700, say: 2200 },
  // 气泡：右边离宠物右边 58，底边离脚 19，最宽 210，字 15，从右下角长出来
  bubble: { right: 58, bottom: 19, max: 210, font: 15, origin: 'right bottom' },
  /** area 是题组件的 area；box = { H 屏幕高, n 候选字个数 } */
  spot(area, box) {
    const L = tray((box && box.n) || 8, area), H = (box && box.H) || area.h; // L.y 比真的字块低 2（draw.js 把盘子往上提了 2）
    return { right: Math.round(area.w - (L.x + L.w) - 8), bottom: Math.round(H - L.y + 1), by: 0.44 };
  },
};
