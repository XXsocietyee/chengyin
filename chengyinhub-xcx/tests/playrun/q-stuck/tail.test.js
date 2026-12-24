'use strict'
// 真机 1224：停在最底下、正文变矮就卡死。整局走三站，每次 setData 以后都量：停的位置不许落到新的底下面去；停稳以后垫的那截撤干净，不留空白。
const test = require('node:test'), assert = require('node:assert/strict')
const { start, sleep, VH, TALL } = require('./kit.js'), { asking } = require('../../../pages/play/utils/story-tail.js')
TALL.kit = 0   // 开了掷骰、题在外壳里画：正文里那一行是空的

/** on = 垫；不垫的那份用来证明这个台子量得出来 */
async function walk(t, on, reduced) {
  const w = await start({ cut: true, kinds: ['choice'] }), page = w.page, dead = [], blank = []; t.after(() => w.close())
  if (reduced) page.data.reducedMotion = true
  const set = page.setData
  page.setData = (p, cb) => { set.call(page, p, cb); const r = w.box.rows(), most = Math.max(0, r.all - VH); if (page.data.chapterFull && !(on && asking(page.data, p)) && w.box.top > most + 0.5) { dead.push(Object.keys(p).join() + ' ' + Math.round(w.box.top - most)); w.box.put(most, 'clamp') } }
  if (on) { page._sky = true; page._tailOn(); page._sky = false }   // 垫的在外面，撤的那一次也量得到
  const calm = async (at) => { await sleep(1900); const r = w.box.rows(); if (page.data.tail || w.box.top + VH > Math.max(VH, r.end) + 1) blank.push(at + ' 垫着 ' + page.data.tail) }
  await w.opening(); w.clear()
  for (let n = 1; n <= 3; n += 1) {
    w.box.put(1e6, 'hand'); await w.start(n); await sleep(120); await w.give('choice', true)
    await w.until(() => w.shell && w.ph === 'read' && w.shell._m.view().ready, '能点继续', 6000)
    w.shell.onNext(); await w.until(() => w.done.has(n), '走完'); w.box.put(1e6, 'hand'); if (on) await calm('第 ' + n + ' 站'); else await sleep(150)
    if (page._chapterTrailNext) { page.onStoryDone(); await w.until(() => !page._chapterTrailNext, '下一章'); await w.door() }
  }
  return { dead, blank }
}
test('不垫：台子量得出落到底下面去', { timeout: 60000 }, async (t) => { const r = await walk(t, false); assert.ok(r.dead.length > 0) })
for (const reduced of [false, true]) test(`垫着走三站${reduced ? '，减弱动态' : ''}：一次都不落到底下面，停稳以后不留空白`, { timeout: 60000 }, async (t) => { const r = await walk(t, true, reduced); assert.deepEqual(r, { dead: [], blank: [] }) })

test.after(() => setImmediate(() => process.exit()))
