'use strict'
// 拍哪几张：name 第几条，at 第几毫秒；label 从哪一刻算起。throw 是手指速度，from:'land' 从落定算
module.exports = [
  { name: '1-纸本字色-旧纸', scene: 'start', look: 'paper', pal: 'yellow', n: 15, label: '轮到你后', at: [1800] },
  { name: '2-返回-滚着', scene: 'start', look: 'stardust', n: 15, label: '松手后', throw: [0.2, -1.4], at: [600] },
  { name: '3-推近不动字-掷出20', scene: 'start20', look: 'cyber', n: 20, label: '落定后', throw: [0.1, -1.4], from: 'land', at: [900] },
  { name: '4-断行-宽320', scene: 'mid', look: 'survival', kind: 'mid', n: 7, say: '砸到我了！要不要看看写的什么？', w: 320, h: 692, label: '轮到你后', at: [1500] },
  { name: '5-恢复球-末世蓝天', scene: 'hp', look: 'survival', pal: 'blue', ball: 'hp', label: '掉下来后', hand: 1200, hold: 900, far: 90, at: [1500] },
  { name: '6-骰子回屏内', scene: 'start4', look: 'stardust', pal: 'default', n: 4, label: '落定后', throw: [1.4, -1.2], want: [4.25, -21], from: 'land', at: [400] },
]
