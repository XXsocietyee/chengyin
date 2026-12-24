'use strict'
// 拍哪几张：at 第几毫秒；from:'land' 从停稳算。r11-zi 用
const T = [0, 300, 600, 900, 1200, 1800], c20 = (look, pal = 'default') => ({ name: '20-' + look + (pal === 'default' ? '' : '-' + pal), scene: 'start20', look, pal, n: 20, label: '停稳后', throw: [0.1, -1.4], from: 'land', at: T })
module.exports = [c20('cyber'), c20('paper'), c20('stardust'), c20('survival')]
