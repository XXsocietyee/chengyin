'use strict'
// 第 2、3 条：影子、箭头、气泡、阿蓬站位、恢复球
const mid = { scene: 'mid', kind: 'mid', n: 7, say: '砸到我了！要不要看看写的什么？' }
module.exports = [
  ...[[320, 692], [390, 844], [430, 932], [320, 568]].map(([w, h]) => ({ name: `箭头-纸本-${w}x${h}`, scene: 'start', look: 'paper', n: 15, w, h, label: '轮到你后', at: [1800] })),
  ...[[320, 692], [320, 568]].map(([w, h]) => ({ name: `气泡-末世-${w}x${h}`, ...mid, look: 'survival', w, h, label: '轮到你后', at: [1500] })),
  ...['stardust', 'paper', 'survival', 'cyber'].map((look) => ({ name: '影子-' + look, scene: 'start', look, n: 15, label: '松手后', throw: [0.2, -1.4], at: [300, 600] })),
  { name: '影子-返回-星尘', scene: 'start', look: 'stardust', n: 15, label: '松手后', throw: [0.2, -1.4], back: 500, at: [500, 600] },
  { name: '站位-星尘', scene: 'start4', look: 'stardust', n: 4, label: '停稳后', throw: [1.4, -1.2], want: [4.25, -21], from: 'land', at: [0, 400] },
  { name: '恢复球-城市', scene: 'hp', look: 'cyber', ball: 'hp', label: '掉下来后', at: [1500] },
]
