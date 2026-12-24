'use strict'
// 分点（骰子碎以后第几毫秒）。n 掷出几；from:'points' 从分点开始算，'keep' 从点「收进背包」算
const one = (name, look, pal, more) => ({ name, scene: 'p14', look, pal, n: 14, label: '分点后', throw: [0.1, -1.4], from: 'points', at: [2600], ...more })
module.exports = [
  one('1-亮纸-白', 'paper', 'white'), one('1-亮纸-红', 'paper', 'red'), one('1-亮纸-黄', 'paper', 'yellow'), one('1-亮纸-蓝', 'paper', 'blue'), one('1-黑纸', 'paper', 'default'),
  one('2-末世', 'survival', 'default'), one('2-城市', 'cyber', 'default'), one('2-星尘', 'stardust', 'default'),
  // 标题：末世才有柔影，四边放大看
  one('3-标题', 'survival', 'default', { from: 'keep', label: '收下后', at: [100] }),
  one('3-标题-没改', 'survival', 'default', { from: 'keep', label: '收下后', at: [100], oldTitle: true }),
  // 从点「收进背包」算起：纸在掉、刚碎、炸开、在落、按钮出来
  one('4-连续-赢', 'paper', 'white', { from: 'keep', label: '收下后', at: [150, 550, 850, 1400, 2400] }),
  one('4-连续-没过', 'survival', 'default', { scene: 'p8', n: 8, at: [100, 300, 700, 1200, 2200] }),
  // 从第 2600 毫秒开始把左边那个往左拨、右边那个往右拨
  one('5-拨过-宽320', 'paper', 'yellow', { w: 320, h: 692, at: [2600, 4000], drag: [[2650, 'down', 80], [2700, 'move', 60], [2800, 'move', 40], [3000, 'up', 40]] }),
  one('5-拨过-宽430', 'paper', 'blue', { w: 430, h: 932, at: [2850, 4000], drag: [[2650, 'down', 100], [2700, 'move', 80], [2800, 'move', 60], [3000, 'up', 60]] }),
  one('5-掷出20-宽320矮屏', 'stardust', 'white', { scene: 'p20', n: 20, w: 320, h: 568, at: [3000] }),
]
