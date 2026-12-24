'use strict'
// 最后一掷的画布还得慢：晚 1 秒，结果和平常一样，路线图不叠上去；一直不还，路线图、护照照样出来。快慢是写死的，和机器忙不忙没关系。
const test = require('node:test'), assert = require('node:assert/strict')
const { play, createBook } = require('./game.js'), { rest } = require('./allow.js'), { mock } = require('../story-page/kit.js')
const MOST = 150
/** 同一刻账上都有谁：骰子的画布还占着时路线图、护照出来过没有；宠物那块（比骰子晚还）和路线图叠着时最多多少 */
function eye(book) {
  const seen = { both: false, map: false, book: false, pet: 0 }, look = () => { const by = book.list().map((x) => x.by), has = (n) => by.includes(n), map = has('run-map'), pass = has('run-passport'); seen.map = seen.map || map; seen.book = seen.book || pass; seen.both = seen.both || (has('run-duel') && (map || pass)); if (map && has('run-ground')) seen.pet = Math.max(seen.pet, book.mb) }, t = setInterval(look, 2)
  return { seen, stop: () => clearInterval(t) }
}
/** 玩家一句话都没写过：服务器给的那份里没有 echo，收场等故事页铺好，骰子的画布到换屏才还 */
let n = 0
const mute = () => { const user = 'mute' + process.pid + (n += 1); return { user, serve: (r) => { if (!r.url.startsWith('/api/play/check/run/')) return false; const a = mock.call(user, r.method, r.url, Object.fromEntries(Object.entries(r.data || {}).filter(([, v]) => v !== undefined).map(([k, v]) => [k, String(v)]))), d = a && a.data, run = d && (d.run || d); if (run && run.echo) run.echo = []; r.success(a); return true } } }
const WAYS = { '写过话，收到一半先还': () => ({}), '没写过话，换屏才还': mute, '减弱动态，换屏才还': () => ({ reduced: true }) }
module.exports = (style) => {
  for (const [name, o] of Object.entries(WAYS)) for (const late of [0, 1000]) test(`${style} ${name}${late ? '，再晚 1 秒' : ''}：先还后建，不叠`, async (t) => {
    const book = createBook(), e = eye(book), left = rest(await play(style, book, undefined, { ...o(), late })); e.stop()
    t.diagnostic(`最多 ${book.peak.mb.toFixed(1)}MB（${book.peak.at}）；路线图和宠物那块叠着时 ${e.seen.pet.toFixed(1)}MB`)
    assert.ok(e.seen.map && e.seen.book, '路线图、护照没出来'); assert.ok(!e.seen.both, '骰子的画布还没还，就建了别的'); assert.deepEqual(left, []); assert.deepEqual([...new Set(book.used)], [])
    assert.ok(book.peak.mb < MOST, `${book.peak.at} 同时占 ${book.peak.mb.toFixed(1)}MB`)
  })
  test(`${style} 画布一直没还：等不到也走得到护照`, async () => { const book = createBook(), e = eye(book); await play(style, book, undefined, { late: Infinity }); e.stop(); assert.ok(e.seen.book, '护照没出来') })
}
