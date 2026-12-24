'use strict'
// 九种题、章节翻页、宠物模式、手写的话、三颗骰子、入场码：刚进来就走、图在路上走、演到一半走、演完走，账上都是 0。
const test = require('node:test'), assert = require('node:assert/strict')
const { createBook } = require('./book.js'), { phone, quiz, part, PARTS, NAME, CUTS } = require('./parts.js'), { rest } = require('./allow.js')
const run = async (what, f) => { const book = createBook(); phone(book); await f(book); assert.deepEqual(rest(book.left()), [], what + ' 走了还剩'); assert.deepEqual([...new Set(book.used)], [], what + ' 还掉的又拿来画了'); return book.peak.mb }
module.exports = (look) => {
  // 四个 cut：刚进来、图在路上、换一次配色（同一块画布接着用）、答对出完成品图
  for (const kind of Object.keys(NAME)) test(`${look} 题 ${kind}`, async () => { let mb = 0; for (const [cut, turn] of [[0], [90], [600, 1], [5000]]) mb = Math.max(mb, await run(`${kind} ${cut}`, (b) => quiz(b, look, kind, cut, turn))); assert.ok(mb > 1, '没画过，账本白记') })
  for (const name of Object.keys(PARTS)) test(`${look} ${name}`, async () => { let mb = 0; for (const cut of CUTS) mb = Math.max(mb, await run(`${name} ${cut}`, (b) => part(b, name, look, cut))); assert.ok(mb > 0.05, '没画过，账本白记') })
}
