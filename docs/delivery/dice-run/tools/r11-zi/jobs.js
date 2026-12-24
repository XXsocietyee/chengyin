'use strict'
// 交付的原图（1170×2532，三倍）。at 第几毫秒；from:'land' 从停稳算；back 第几毫秒按返回
const mid = { scene: 'mid', kind: 'mid', n: 7, say: '砸到我了！要不要看看写的什么？' }, c20 = (look, name, at) => ({ name: '1-掷出20-' + name, scene: 'start20', look, n: 20, label: '停稳后', throw: [0.1, -1.4], from: 'land', at })
module.exports = [
  c20('cyber', '城市', [0, 300, 900, 1800]), c20('paper', '纸本', [0, 300, 900, 1800]),
  { name: '2-影子-按返回', scene: 'start', look: 'stardust', n: 15, label: '松手后', throw: [0.2, -1.4], back: 500, at: [600] },
  { name: '3.1-箭头-纸本宽320', scene: 'start', look: 'paper', n: 15, w: 320, h: 692, label: '轮到你后', at: [1800] },
  { name: '3.2和3.3-返回和标题-恢复球', scene: 'hp', look: 'cyber', ball: 'hp', label: '掉下来后', at: [1500] },
  { name: '3.4-气泡-320x568', ...mid, look: 'survival', w: 320, h: 568, label: '轮到你后', at: [1500] },
  { name: '3.5-站位', scene: 'start4', look: 'stardust', n: 4, label: '停稳后', throw: [1.4, -1.2], want: [4.25, -21], from: 'land', at: [400] },
  { name: '3.7-16和11没有白点-纸本', scene: 'start', look: 'paper', n: 15, label: '轮到你后', at: [1500] },
]
