'use strict'
// 二十种配色掷出 20，量对比用：node pair.js … --jobs jobs-20.js --mask 1 --scale 1，再 python3 measure.py <目录>
module.exports = ['cyber', 'paper', 'stardust', 'survival'].flatMap((look) => ['default', 'red', 'yellow', 'blue', 'white'].map((pal) => ({ name: `20-${look}-${pal}`, scene: 'start20', look, pal, n: 20, label: '停稳后', throw: [0.1, -1.4], from: 'land', at: [0, 300, 600, 900, 1200, 1800] })))
