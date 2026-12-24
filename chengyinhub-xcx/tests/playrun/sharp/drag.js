#!/usr/bin/env node
'use strict';
// 每种题停稳以后按下去、拖一遍、松手，一格一格量：最长一格多少毫秒，和停稳时画布、贴图一共多大。处理器降到四分之一。
//   node tests/playrun/sharp/drag.js [另一份代码的 chengyinhub-xcx] [哪几种题]
// 只算脚本花的时间，显卡那一份没算（这里是软件显卡，没有意义）。浏览器里量的，真机另外量。
const { LOOKS, KINDS, launch, open } = require('./open.js');
const PATH = { choice: [[200, 330], [200, 460]], image: [[60, 330], [340, 330], [340, 480], [60, 480], [60, 330]], spell: [[60, 330], [340, 340], [60, 370], [340, 400]], order: [[130, 420], [140, 560], [140, 330]], match: [[300, 420], [300, 290], [262, 290]], sorting: [[195, 290], [120, 380], [280, 470], [195, 560]], story: [[60, 395], [330, 395]] };
(async () => {
  const xcx = process.argv[2] || undefined, b = await launch(), out = [];
  const only = process.argv[3]; for (const kind of only ? only.split(',') : KINDS) for (const look of LOOKS) {
    const s = await open(b, { xcx, kind, look }); await s.rest(kind === 'sorting' ? 9000 : undefined);
    await s.slow(4); const mb = (await s.ask(() => MEM())).reduce((n, x) => n + x.mb, 0), P = PATH[kind];
    const T = await s.ask(async (Q) => { const T = [], one = async (f) => { const t = performance.now(); f(); await SHOT.to(SHOT.t + 16); T.push(performance.now() - t); }; window.LAZY = true; await one(() => FN.down(Q[0])); for (let i = 1; i < Q.length; i += 1) for (let k = 1; k <= 14; k += 1) await one(() => FN.move([Q[i - 1][0] + (Q[i][0] - Q[i - 1][0]) * k / 14, Q[i - 1][1] + (Q[i][1] - Q[i - 1][1]) * k / 14])); await one(() => FN.up(Q[Q.length - 1])); for (let k = 0; k < 40; k += 1) await one(() => {}); return T; }, P);
    const sorted = T.slice().sort((x, y) => x - y); out.push([kind, look, mb.toFixed(1), T[0].toFixed(0), sorted.at(-1).toFixed(0), sorted[Math.floor(T.length * 0.9)].toFixed(0)]); await s.page.close();
  }
  await b.close(); console.log('题 外观 占MB 按下那格ms 最长一格ms 九成在ms以内'); out.forEach((r) => console.log(r.join(' ')));
})();
