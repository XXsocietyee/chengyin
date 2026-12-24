'use strict'
// 半路就走：每一屏走到一半离开，账上也是 0。切到后台再走也一样。
const test = require('node:test'), assert = require('node:assert/strict')
const { play, createBook } = require('./game.js'), { rest } = require('./allow.js')
const WAY = [['start'], ['start', 'open'], ['start', 'open', 'points'], ['start', 'open', 'points', 'map', 'gate'], ['start', 'open', 'points', 'map', 'gate', 'mid']], LOOKS = ['paper', 'stardust', 'survival', 'cyber']
WAY.forEach((names, i) => { for (const hide of [0, 1]) { const look = LOOKS[(i + hide) % 4]
  test(`${look} 走到 ${names[names.length - 1]}${hide ? '，切后台' : ''}，离开`, async () => { const book = createBook(); assert.deepEqual(rest(await play(look, book, names, { hide })), []); assert.deepEqual([...new Set(book.used)], []) })
} })
