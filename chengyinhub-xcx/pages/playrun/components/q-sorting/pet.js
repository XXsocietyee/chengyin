// 分类里的宠物，照原型 kinds/sorting/pet.js。这道题是「划一条线，再用手拉成两半」：有一条分错，两半就拽不开。
// 它唯一多做的一件事：答错探出头来，也帮着拽两下，没拽动（tug，交给 run-pet.bad）。
module.exports = {
  ok: ['我就说能分开。', '一拉就开，痛快！', '哇，好利索。'],
  ok2: ['这回松手了。', '你看，拉开了吧。'],
  bad: ['我也拽不动……', '嘿哟！还粘着呢。', '咦，拉不开。'],
  wait: { ok: 1.5, bad: 1.75 }, // 对：做完的样子站稳再欢呼。错：线退完、心碎完再探头
  // 现代题预留区 floor=goTop-152，限制起跳高度不压到纸片与「钥匙」等底行字
  hop: { once: true, ms: 560, frames: [[0, 1, 1, 0], [0.2, 1.12, 0.82, 0], [0.55, 0.96, 1.06, -14, 'out'], [1, 1, 1, 0, 'in']], low: -6 },
  tug: { x: [0, 9, 1, 11, -3, 0], turn: 0.5, ms: 900, delay: 420 },
  // box.bottom 是纸的下沿，题组件在 settle 里带。题下面有空就多探一点，没空就只露个头，不碰最后一句
  spot(area, box) {
    const low = (box && box.bottom) || area.bottom;
    const more = Math.round(Math.max(0, Math.min(40, area.h - 50 - low)));
    return { right: 4, bottom: more, by: 0.9, slide: { down: 170 + more * 1.2 }, bub: { bottom: 60, max: 236 } };
  },
};
