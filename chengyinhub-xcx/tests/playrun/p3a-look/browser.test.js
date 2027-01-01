'use strict'
const test = require('node:test')
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const { run } = require('./run')

// 常规浏览器分片没有外部图集。断网时只检查包内确有站姿图的阿蓬。
// 五宠动作图仍由 run.js 的原图集走查负责。
for (const look of ['paper', 'stardust']) {
  test(look + ' 包内阿蓬像素和摇球截图节点', async () => {
    const targets = ['peng', '体力归零', '摇着']
    if (look === 'paper') targets.unshift('choice-result')
    const out = fs.mkdtempSync(path.join(os.tmpdir(), 'p3d-'))
    await run(look, 'quiz', undefined, targets, { offline: true, out })
    console.log(out, fs.readdirSync(out).filter(name => name.endsWith('.png')).length, '张')
  })
}
