'use strict';
// 选字时宠物说的话和站的地方，照搬原型 kinds/spell/pet.js。
// 下半截是字块，手马上要去换字，所以答错时不从底边探头，站到字块盘的上沿，在匾和字块之间那条空墙上。
const { tray } = require('./model.js');

// 匾的下沿在哪，draw.js 摆好匾就记一笔；外壳给不出这个数。只认同一块 area 的
let last = null;
const same = (a, b) => ['w', 'h', 'top', 'bottom'].every((k) => a[k] === b[k]);
const TALK = 60; // 站着说一句话，从脚底到气泡顶要这么高
const HEAD = { by: 0.4, tall: 42 }; // 只露头时小一点，字块底下那一条里看得见大半个头

module.exports = {
  ok: ['一笔都没差。', '接上了！', '这几个字我会念。'],
  ok2: ['这下顺眼了。', '早该是它。'],
  bad: ['好像差了一笔。', '看着有点别扭。', '我认字也不多。'],
  wait: { ok: 0.64, bad: 0.52 },
  // 答错这样来（网页 kinds/spell/pet.css）：站着从右边 260 外滑进来，说完再滑出去，不从底下探头。x 等 run-pet 收
  slide: { up: 0, x: 260, ms: 500, ease: 'glide' },
  // 气泡：它缩到 .44，网页把气泡放大 2.27 倍补回来，这里直接写放大以后的数
  bub: { right: 132, bottom: 44, max: 476.7, size: 34.05, pad: [25, 34.05], zoom: 2.27 },
  // draw.js 摆好匾就来记一笔
  mark(area, foot, sheet, side, few, modern) { last = { area: Object.assign({}, area), foot, sheet, side, few, modern }; },
  /** 匾整张的上下沿，外壳排话要用。没摆好回 null */
  sheet(area) { return last && area && same(last.area, area) ? last.sheet || null : null; },
  /** area 是题组件的 area；box = { H 屏幕高, n 候选字个数 } */
  spot(area, box) {
    // 字块在上时，站在匾下、确认键上方。
    if (last && last.modern && same(last.area, area)) {
      const tight = area.bottom - last.foot < TALK;
      return { right: 8, bottom: area.h - area.bottom, by: tight ? HEAD.by : 0.44, tight };
    }
    const L = tray((box && box.n) || 8, area, last && same(last.area, area) ? last.side : 0, last && same(last.area, area) && last.few), H = (box && box.H) || area.h; // L.y 比真的字块低 2（draw.js 把盘子往上提了 2）
    const right = Math.round(area.w - (L.x + L.w) - 8), top = L.y - 2, foot = box && box.foot != null ? box.foot : last && same(last.area, area) ? last.foot : null;
    if (area.w < 390) { // 390 起照原型
      // 匾和字块之间站不下、说不开：到字块底下露个头，不说话。末排右边空着就从空的那里露，多露一点
      if (foot != null && top - 3 - foot < TALK) {
        const n = (box && box.n) || 8, spare = L.rows * L.co - n, low = spare * (L.size + L.gap) > 60 ? L.at(L.co * (L.rows - 1) - 1).y + L.size : L.y + L.h;
        return { right: Math.max(4, right), bottom: Math.min(0, Math.round(H - low + 2 - 3 - HEAD.tall)), by: HEAD.by, tight: true };
      }
      return { right, bottom: Math.round(H - top + 3), by: 0.44 };
    }
    return { right, bottom: Math.round(H - L.y + 1), by: 0.44 };
  },
};
