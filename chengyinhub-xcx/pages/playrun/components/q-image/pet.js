'use strict';
// 宠物看着你做选图题。句子和站位照搬原型 kinds/image/pet.js；句子里要叫名字写 {pet}。
module.exports = {
  ok: ['你眼睛真尖。', '我也是看的这张！', '圈得真圆。'],
  ok2: ['嗯，就是它。', '我就说再看看嘛。'],
  bad: ['我也看花眼了。', '凑近点，再瞧瞧。', '我刚也盯着它看。'],
  droop: true,   // 一直垂着头到缩回去：半路站直了角会顶到图
  wait: { bad: 1.7 },   // 等那一圈自己坏完再来
  // 只在图底下那条空里露头，不压图；空多少就多露多少。box = {low 图的底边, floor 摆图最低到哪}
  // 露多少写在 slide.up 里（越小露得越多），跟着它一起缩；气泡离底边一直是 54，不折行
  spot(area, box) {
    const more = box ? Math.round(Math.max(0, Math.min(50, (box.floor - box.low) / 0.72)) * 10) / 10 : 0;
    return { right: 8, bottom: 0, by: 0.72, slide: { up: 50 - more }, bub: { right: 132, bottom: 54 - more, max: 999, size: 19, pad: [6, 14] } };
  },
  // 一次答对：你画了一圈，它也原地转一圈，方向跟你画的一样（settle 的 box.cw）。
  // 只有半圈的图，另外半圈左右翻过来，在背对着的那一格翻
  hop: { once: true, ms: 560, frames: [[0, 1, 1, 0], [0.2, 1.12, 0.82, 0], [0.55, 0.96, 1.06, -14, 'out'], [1, 1, 1, 0, 'in']], low: -6 },
  spin: { once: true, after: 1.25, ms: 105, acts: ['walkf', 'walk', 'walks', 'walkq', 'walkb', 'walkq', 'walks', 'walk', 'walkf'] },
};
