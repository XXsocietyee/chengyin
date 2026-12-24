'use strict'
// 分点（骰子碎以后第几毫秒）。n 掷出几；from:'points' 从分点开始算，'keep' 从点「收进背包」算
const one = (name, look, pal, more) => ({ name, scene: 'p14', look, pal, n: 14, label: '分点后', throw: [0.1, -1.4], from: 'points', at: [2600], ...more })
module.exports = [
  one('1-亮纸-白', 'paper', 'white'), one('1-亮纸-红', 'paper', 'red'), one('1-亮纸-黄', 'paper', 'yellow'), one('1-亮纸-蓝', 'paper', 'blue'), one('1-黑纸', 'paper', 'default'),
  one('2-末世', 'survival', 'default'), one('2-城市', 'cyber', 'default'), one('2-星尘', 'stardust', 'default'),
]
