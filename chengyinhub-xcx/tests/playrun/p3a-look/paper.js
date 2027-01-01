'use strict'
const test = require('node:test')
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const { run } = require('./run')

// 每个视口按现有浏览器分片独立跑，保留完整动画、截图和原始检查时限。
module.exports = width => test('纸本 ' + width + ' 阿蓬与继续的像素重叠为零', async () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'p3d-paper-'))
  await run('paper', 'quiz', width, ['choice-result'], { offline: true, out })
})
