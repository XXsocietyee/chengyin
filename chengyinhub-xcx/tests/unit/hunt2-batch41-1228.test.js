'use strict'
const test = require('node:test'), assert = require('node:assert/strict')
const fs = require('node:fs'), path = require('node:path')
const X = path.resolve(__dirname, '../..')

test('onPickChapter: card 为空（越界或章表缩短）时直接返回 false 不抛错', () => {
  const js = fs.readFileSync(path.join(X, 'pages/play/index.js'), 'utf8')
  const start = js.indexOf('  onPickChapter(e) {')
  assert.ok(start > 0)
  const body = js.slice(start, start + 900)
  assert.match(body, /if \(!card\) return false;/, '访问 card.id 前必须先拦截空 card，避免 TypeError')
})

test('onPickChapter: 从回看旧章切回当前进行中章节（state !== completed）时必须清空 _chapterReadCursor', () => {
  const js = fs.readFileSync(path.join(X, 'pages/play/index.js'), 'utf8')
  const start = js.indexOf('  onPickChapter(e) {')
  assert.ok(start > 0)
  const body = js.slice(start, start + 1800)
  assert.match(body, /else this\._chapterReadCursor = null;/, '切回当前章必须清掉 _chapterReadCursor，否则 _endLay 与 continueChapterGate 会一直挡住玩家')
})
