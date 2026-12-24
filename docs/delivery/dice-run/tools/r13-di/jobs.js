'use strict'
// 交付的并排图。黑红黄蓝白五种纸等着扔；红、黑各一张赢后 1000 毫秒；320 宽；镜头往前压到最近：掷出 20，停稳那一刻镜头往前走得最多，900 毫秒前后整块放得最大
const P = { default: '黑纸', red: '红纸', yellow: '黄纸', blue: '蓝纸', white: '白纸' }, one = (pal, q) => ({ scene: 'start', look: 'paper', pal, n: 15, ...q })
module.exports = [
  ...Object.keys(P).map((p) => one(p, { name: '等着扔-' + P[p], label: '轮到你后', at: [1500] })),
  ...['default', 'red'].map((p) => one(p, { name: '赢了-' + P[p], label: '停稳后', throw: [0.1, -1.4], from: 'land', at: [1000] })),
  one('default', { name: '等着扔-黑纸-320宽', w: 320, h: 692, label: '轮到你后', at: [1500] }),
  one('default', { name: '镜头往前压-黑纸', scene: 'start20', n: 20, label: '停稳后', throw: [0.1, -1.4], from: 'land', at: [0, 900] }),
]
