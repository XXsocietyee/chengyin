/* 时间表（毫秒）和自带短句。照原型 dice.js 的 BEAT、SAY。
   和原型不同的只有「越过门槛」那一串：等待收紧，动作一个不少，好让落定到能点不超过 4000。 */
'use strict';
module.exports = {
  BEAT: {
    fly: 600,                                   // 从故事里飞过来
    ready: { first: 780, mid: 90, end: 140 },   // 落地后多久能拎
    hold: [180, 300],                           // 落定以后先不说话：远 → 近
    pour: { sure: 150, far: 220, near: 320 },   // 加成从第一颗出发到最后一颗出发
    wing: { sure: 220, far: 230, near: 250 },   // 一颗飞多久
    leapHold: 200, leapPour: 180, leapWing: 200,// 会越过门槛时，前面这一段收紧
    breath: 320, leap: 260, rest: [60, 120],    // 越过门槛的那一颗：停一口气，飞过去，后面的一把收掉
    fool: [620, 280],                           // 落在幸运面上：先让它得意，再停一口气
    short: 160,                                 // 全用完还差一点
    walk: 700                                   // 问要不要重掷时，一步多久
  },
  NET: { wait: 8000, hold: 2500, land: 6000, back: 900, limit: 3950 },
  HINT: { first: 600, again: 5000, taunt: [2000, 2300, 1300] },
  SAY: { fool: n => '才 ' + n + '？', end: '这回，我可不让你。', edge: '别停那儿！', wait: '等等……', ask: '认输？', re: '还来？' }
};
