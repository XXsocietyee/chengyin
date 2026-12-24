'use strict'
// 一整局（开局、掷骰、分点、故事、恢复球、结尾、纪念）带着真大小的画布走完再离开，账上要是 0；换五个玩家连进五次，每次都一样。
const test = require('node:test'), assert = require('node:assert/strict')
const { play, createBook } = require('./game.js'), { rest } = require('./allow.js')
const MOST = 150   // 同时占着的画布、图、贴图，一屏最多这么多 MB
module.exports = (style) => test(`${style} 连进五次，每次离开都还干净`, async (t) => {
  const book = createBook(), after = []
  for (let i = 0; i < 5; i += 1) { after.push(rest(await play(style, book))); if (after[i].length) break }
  for (const [s, m] of book.marks) if (s) t.diagnostic(`${s} ${(m.bytes / 1048576).toFixed(1)}MB：${m.list.slice(0, 4).map((x) => `${x.by} ${x.size}`).join('、')}`)
  after.forEach((left, i) => assert.deepEqual(left, [], `第 ${i + 1} 次离开还剩`))
  assert.deepEqual([...new Set(book.used)], [], '还掉的又拿来画了')
  assert.ok(book.peak.mb < MOST, `${book.peak.at} 同时占 ${book.peak.mb.toFixed(1)}MB`)
  const seen = [...book.marks.values()].flatMap((m) => m.list.map((x) => x.by)).join()
  for (const who of ['run-duel', 'run-ground', 'run-points', 'run-ball', 'run-pet']) assert.ok(seen.includes(who), who + ' 没画过，账本白记')   // 防着假环境哪天又不给画布
})
