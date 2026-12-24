/* 和网页并排的那几张：docs/delivery/dice-run/tools/r11-zi/pair.js --jobs 用。
   等着扔从轮到你算 1800 毫秒（小程序的骰子 600 到 1550 毫秒自己抬一下，站定了再比）；停稳那一刻是 0；赢从停稳算，2200 是光放开以后 1000 毫秒 */
'use strict';
const L = { survival: '末世', paper: '纸本', cyber: '城市', stardust: '星尘' };
const wait = (look, x) => ({ name: L[look] + '-等着扔', scene: 'start', look, n: 15, label: '轮到你后', at: [1800], ...x }), land = (look, x) => ({ name: L[look] + '-赢', scene: 'start', look, n: 15, label: '停稳后', throw: [0.2, -1.4], from: 'land', at: [0, 2200], ...x });
const crit = look => ({ ...land(look), name: L[look] + '-掷出20', scene: 'start20', n: 20, at: [0, 900, 1800] });
module.exports = [...Object.keys(L).flatMap(k => [wait(k), land(k)]), ...Object.keys(L).map(crit),
  land('paper', { name: '纸本-红纸-赢', pal: 'red', at: [900, 1300, 2200] }),
  /* corner：右下角那只的 box()，照网页那一页量的；要拍图工具传给 _back */
  ...['survival', 'stardust'].map(look => ({ name: '走回去-' + L[look], scene: 'start', look, n: 15, label: '松手后', throw: [0.2, -1.4], back: 500, corner: { x: 327, bottom: 825, h: 88 }, at: [600, 700, 800, 900, 1000, 1100] })),
  { name: '星尘-返回', scene: 'start', look: 'stardust', n: 15, label: '松手后', throw: [0.2, -1.4], back: 500, at: [200, 400, 600, 800] },
  { ...land('survival'), name: '末世-输', scene: 'start4', n: 4, at: [1500] }, wait('survival', { name: '末世-小屏-等着扔', w: 320, h: 568 }),
  ...[['mian', '棉'], ['douya', '豆芽'], ['gudu', '咕嘟'], ['mashu', '麻薯']].map(([pet, n]) => wait('survival', { name: '宠物-' + pet, pet })),
  land('survival', { name: '矮的宠物-麻薯-赢', pet: 'mashu' })];
