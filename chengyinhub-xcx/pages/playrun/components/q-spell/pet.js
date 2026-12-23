'use strict';
// 选字时宠物说的话和站的地方，照搬原型 kinds/spell/pet.js。
// 下半截是字块，手马上要去换字，所以答错时不从底边探头，站到字块盘的上沿，在匾和字块之间那条空墙上。
const { tray } = require('./model.js');

module.exports = {
  ok: ['一笔都没差。', '接上了！', '这几个字我会念。'],
  ok2: ['这下顺眼了。', '早该是它。'],
  bad: ['好像差了一笔。', '看着有点别扭。', '我认字也不多。'],
  wait: { ok: 0.64, bad: 0.52 },
  // 答错这样来（网页 kinds/spell/pet.css）：站着从右边 260 外滑进来，说完再滑出去，不从底下探头。x 等 run-pet 收
  slide: { up: 0, x: 260, ms: 500, ease: 'glide' },
  // 气泡：它缩到 .44，网页把气泡放大 2.27 倍补回来，这里直接写放大以后的数
  bub: { right: 132, bottom: 44, max: 476.7, size: 34.05, pad: [25, 34.05] },
  /** area 是题组件的 area；box = { H 屏幕高, n 候选字个数 } */
  spot(area, box) {
    const L = tray((box && box.n) || 8, area), H = (box && box.H) || area.h; // L.y 比真的字块低 2（draw.js 把盘子往上提了 2）
    return { right: Math.round(area.w - (L.x + L.w) - 8), bottom: Math.round(H - L.y + 1), by: 0.44 };
  },
};
