// 做排序时宠物的话和站位，照搬原型 kinds/order/pet.js。秒。
// 捋完的工具掉在右下角，所以答错时它从左下角探头，气泡朝右。
// 几条排得太满、底下没剩多少地方时，只露一点头，不说话（tight），免得挡住最后一条。

const GAP = 7;

/** area 是题组件的 area；box = { top, h, n }，就是组件 settle 里带的 box。回 right / bottom 离右边、底边多少 px */
function spot(area, box) {
  if (!box) return {};
  const all = area.h || area.bottom + 40;
  const H = box.h * box.n;
  const tight = all - (box.top + H + GAP * (box.n - 1)) < 70; // 缝全开时，最后一条下面还剩多高
  return { right: area.w - 118, bottom: tight ? Math.min(0, all - (box.top + H + (box.sag || 0)) - 46) : 0, by: 0.9, side: 'left', tight };
}

module.exports = {
  ok: ['一条缝都没有！', '顺了顺了！', '我早就看出来了。'],
  ok2: ['这回接上了。', '排着排着就顺了。'],
  bad: ['有谁站错队了。', '好像漏风了。', '别急，再捋捋。'],
  // 答错：缝裂开、心碎完再出来。一次答对：先走过来站好，等星星落进那一排再欢呼；试过才对用 ok2
  wait: { ok: 1.8, ok2: 0.8, bad: 1.75 },
  // 气泡朝右，停在工具左边
  bub: { left: 130, bottom: 55, max: 149 },
  spot,
};
