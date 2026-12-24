/* 时间表（毫秒）和自带短句。照原型 dice.js 的 BEAT、SAY。
   一个数都没改；落定到能点不超过 4000 由 test/stage.test.js 看着。 */
'use strict';
module.exports = {
  BEAT: {
    door: 60,                                   // 打开以后先等这么一下
    fly: 600,                                   // 从故事里飞过来
    ready: { first: 780, mid: 90, end: 140 },   // 落地后多久能拎
    hold: [180, 300],                           // 落定以后先不说话：远 → 近
    pour: { sure: 150, far: 220, near: 320 },   // 加成从第一颗出发到最后一颗出发
    wing: { sure: 220, far: 230, near: 250 },   // 一颗飞多久
    breath: 400, leap: 320, rest: [90, 170],    // 越过门槛的那一颗：停一口气，飞过去，后面的一把收掉
    fool: [620, 280],                           // 落在幸运面上：先让它得意，再停一口气
    short: 160,                                 // 全用完还差一点
    clue: 1264,                                 // run-open 递线索那一段
    walk: 700, stay: 1500                                   // 问要不要重掷时，一步多久，走到以后隔多久动一下
  },
  BIG: { talk: 420, in: 340, rest: 1200, fast: 600, out: 200 },   // 输赢大字：进来、停够、点了快进至少停、退下去
  NET: { wait: 35000, hold: 2500, land: 6000, back: 900, limit: 3950 },
  IDLE: { calm: 3000, first: 3400, gap: [3100, 900] },   // 等服务器：滚了多久以后碰地都放轻；多久做第一个小动作，之后隔多久换一样
  HINT: { first: 600, taunt: [2000, 2300, 1300, 2200] },
  SAY: { fool: n => '才 ' + n + '？', end: '这回，我可不让你。', wait: '等等……', ask: '认输？', re: '还来？' }
};
