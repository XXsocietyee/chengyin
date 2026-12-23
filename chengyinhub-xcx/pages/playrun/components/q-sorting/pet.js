// 分类里的宠物，照原型 kinds/sorting/pet.js。这道题是「划一条线，再用手拉成两半」：有一条分错，两半就拽不开。
// 它唯一多做的一件事：答错探出头来，也帮着拽两下，没拽动（tug，交给外壳的 run-pet.lean）。
let bottom = 0; // 纸的下沿，题组件排好以后记在这里

module.exports = {
  ok: ['我就说能分开。', '一拉就开，痛快！', '哇，好利索。'],
  ok2: ['这回松手了。', '你看，拉开了吧。'],
  bad: ['我也拽不动……', '嘿哟！还粘着呢。', '咦，拉不开。'],
  wait: { ok: 1.5, bad: 1.75 }, // 对：做完的样子站稳再欢呼。错：线退完、心碎完再探头
  tug: { x: [0, 9, 1, 11, -3, 0], turn: 0.5, ms: 900, delay: 420 },
  // 题下面有空就多探一点，没空就只露个头，不碰最后一句
  spot(area, box) {
    const low = box && box.bottom ? box.bottom : bottom || area.bottom;
    return { right: 4, bottom: Math.round(Math.max(0, Math.min(40, area.h - 50 - low))), by: 0.9 };
  },
  sheet(y) { bottom = y; },
};
