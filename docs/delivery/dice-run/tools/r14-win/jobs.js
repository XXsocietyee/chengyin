/* r14-win 的对照图：四套停稳后 0、200、500、1000 毫秒，掷出 1、7、14、15、20；红纸赢后 900、1300 毫秒，另外四种纸同两刻。r13-win/pair.js --jobs 用 */
'use strict';
const L = { survival: '末世', paper: '纸本', cyber: '城市', stardust: '星尘' }, P = { default: '本色', red: '红纸', yellow: '黄纸', blue: '蓝纸', white: '白纸' };
const land = (look, n, x) => ({ name: L[look] + '-掷出' + n, scene: 'start' + (n === 15 ? '' : n), look, n, label: '停稳后', throw: [0.2, -1.4], from: 'land', at: [0, 200, 500, 1000], ...x });
module.exports = [...Object.keys(L).flatMap(k => [15, 1, 7, 14, 20].map(n => land(k, n))),
  ...['red'].map(p => land('paper', 15, { name: '纸底-' + P[p], pal: p, at: [0, 900, 1100, 1600] })),   // 只量远处用，不交
  ...Object.keys(P).map(p => land('paper', 15, { name: '纸赢-' + P[p], pal: p, at: [900, 1300] }))];
