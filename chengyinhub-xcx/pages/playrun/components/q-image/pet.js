'use strict';
// 宠物看着你做选图题。句子和站位照搬原型 kinds/image/pet.js；句子里要叫名字写 {pet}。
module.exports = {
  ok: ['你眼睛真尖。', '我也是看的这张！', '圈得真圆。'],
  ok2: ['嗯，就是它。', '我就说再看看嘛。'],
  bad: ['我也看花眼了。', '凑近点，再瞧瞧。', '我刚也盯着它看。'],
  wait: { bad: 1.7 },   // 等那一圈自己坏完再来
  // 只在图底下那条空里露头，不压图；空多少就多露多少。box = {low 图的底边, floor 摆图最低到哪}
  spot: (area, box) => ({ right: 8, bottom: box ? Math.max(0, Math.min(50, (box.floor - box.low) / 0.72)) : 0, by: 0.72 }),
  // 一次答对：你画了一圈，它也原地转一圈，方向跟你画的一样（settle 的 box.cw）。
  // 只有半圈的图，另外半圈左右翻过来，在背对着的那一格翻
  spin: { once: true, after: 1.25, ms: 105, acts: ['walkf', 'walk', 'walks', 'walkq', 'walkb', 'walkq', 'walks', 'walk', 'walkf'] },
};
