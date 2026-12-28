'use strict'
// 铺满整块的 SVG 遮罩要写 preserveAspectRatio='none'，不然只画成正中一个方块，上下的字全被切掉（2026-12-28：第一章章名因此不见）
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
test('故事页铺满的遮罩真的铺满', () => {
  const css = fs.readFileSync(path.join(__dirname, '../../pages/play/index.wxss'), 'utf8')
  const all = css.match(/--mask-full: url\("[^"]*"\)/g) || []
  assert.ok(all.length)
  all.forEach((m) => assert.match(m, /preserveAspectRatio='none'/))
})
