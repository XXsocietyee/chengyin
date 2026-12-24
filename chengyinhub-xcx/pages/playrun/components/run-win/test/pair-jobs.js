/* 和网页并排的那几张：docs/delivery/dice-run/tools/r11-zi/pair.js --jobs 用。
   等着扔从轮到你算 1500 毫秒；停稳那一刻是 0；赢从停稳算，开演以后 1000 毫秒 */
'use strict';
const L = { survival: '末世', paper: '纸本', cyber: '城市', stardust: '星尘' }, WIN = 1000;
const wait = (look, x) => ({ name: L[look] + '-等着扔', scene: 'start', look, n: 15, label: '轮到你后', at: [1500], ...x }), land = (look, x) => ({ name: L[look] + '-赢', scene: 'start', look, n: 15, label: '停稳后', throw: [0.2, -1.4], from: 'land', at: [0, 1500], ...x });
const crit = look => ({ ...land(look), name: L[look] + '-掷出20', scene: 'start20', n: 20 });
module.exports = [...Object.keys(L).flatMap(k => [wait(k), land(k)]), crit('survival'), crit('paper'),
  { ...land('survival'), name: '末世-输', scene: 'start4', n: 4 }, wait('survival', { name: '末世-小屏-等着扔', w: 320, h: 568 })];
