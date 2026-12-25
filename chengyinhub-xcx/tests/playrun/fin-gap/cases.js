'use strict'
// 收场到结局第一笔：旧正文一格不许露；场面全看不见以后 100 毫秒以内要有笔画；不许连着两格（一格 80 毫秒）什么都没有
const test = require('node:test'), assert = require('node:assert/strict'), { leave, launch, has } = require('./kit.js')
const LIST = []
for (const [ask, ends] of [[60, ['赢', '平', '输']], [3000, ['赢', '平', '输']], [6000, ['赢']]]) for (const end of ends) for (const said of [1, 0]) LIST.push([`${end}，${said ? '写过话' : '没写过话'}，结局${ask > 60 ? `晚 ${ask / 1000} 秒` : '马上'}回`, { end, ask, said, chapter: 1 }])
LIST.push(['没写过话，也没有结局那一章，晚 6 秒回', { end: '赢', ask: 6000 }], ['减弱动态，写过话', { end: '赢', said: 1, calm: 1 }], ['减弱动态，没写过话，晚 6 秒回', { end: '赢', chapter: 1, ask: 6000, calm: 1 }], ['每格慢 4 倍，写过话', { end: '赢', said: 1, frame: 64 }])
module.exports = (look, from, to) => test(`收场 → 结局第一笔（${look}）`, { skip: has ? false : '没有 playwright' }, async (t) => {
  const b = await launch(); t.after(() => b.close())
  const todo = LIST.slice(from, to), one = async () => { for (let q; (q = todo.shift());) { const [name, o] = q; await t.test(name, async (s) => {
    const { rows, sum, errs } = await leave(b, { look, rough: 48, ...o }, (o.ask || 0) + 1600); s.diagnostic(JSON.stringify(sum))
    assert.equal(sum.old, 0, '旧正文露了 ' + sum.old + ' 格'); assert.notEqual(sum.first, null, '一直没有结局'); assert.ok(sum.gap <= 100, `场面没了以后空了 ${sum.gap} 毫秒`); assert.ok(sum.blank < 160, `连着空了 ${sum.blank} 毫秒`)
    if (!o.frame) assert.ok(sum.idle <= 400, `大字没了以后空停 ${sum.idle} 毫秒`)
    if (o.said) assert.ok(rows.every((r) => r.bar < 0.02), '顶上闪了章名'); else assert.ok(rows.every((r) => r.bar < 0.02 || r.end > 0.1 || r.scene > 0.5 && !r.wait), '章名没跟着正文一起出来')
    if (!o.said) assert.ok((o.ask < 6000 || rows.some((r) => r.wait)) && rows.filter((r) => r.wait).every((r) => r.scene > 0.3), '话还没回来，骰子那一屏先没了')
    assert.ok(sum.cvs <= 2, '同屏画布 ' + sum.cvs + ' 块'); assert.deepEqual(errs, [])
  }) } }
  await Promise.all([one(), one(), one()])
})
