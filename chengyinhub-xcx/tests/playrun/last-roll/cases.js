'use strict'
// 六种点法各走一遍。红的三样：旧正文（连顶栏）、纯色的方块、空卡；另外屏上一格都不许什么也没有
const test = require('node:test'), assert = require('node:assert/strict'), { open, toEnd, line, launch, has } = require('./kit.js')
const ROAD = ['骰子', '结局', '路线图', '护照'], stamp = (r) => r.btn === '盖章'
const HOW = {
  '出来就点': async (w) => { await w.tap() },
  '300 毫秒点': async (w) => { await w.watch(300); await w.tap() },
  '每半秒点一下，点 18 下': async (w) => { for (let i = 0; i < 18; i += 1) { await w.tap(); await w.watch(500) } },
  '飞快点 18 下': async (w) => { for (let i = 0; i < 18; i += 1) { await w.tap(); await w.run(80) } },
  '停 30 秒点': async (w) => { await w.watch(6000); await w.run(24000, 50); await w.tap() },
  '断网点': async (w) => { await w.offline(); await w.watch(300); await w.tap() },
  '分包一直没来': async (w) => { await w.watch(300); await w.tap(); await w.watch(45000, (r) => r.what === '静态画面') },
  '路线图画不出来': async (w) => { await w.watch(300); await w.tap() },
  '一直点到护照': async (w) => { for (let i = 0; i < 60; i += 1) { await w.tap(); const r = await w.watch(500); if (stamp(r) && i > 20) break } for (let i = 0; i < 4; i += 1) { await w.tap(); await w.watch(500) } },
}
async function walk(browser, how, o) {
  const w = await open(browser, { ...o, noMap: how === '路线图画不出来' })
  try {
    assert.ok(await toEnd(w), '等不到结局：' + line(w.rows)); await HOW[how](w); if (how !== '分包一直没来' && !stamp(w.rows[w.rows.length - 1])) await w.watch(40000, stamp)
    if (how === '分包一直没来') { const r = await w.look(); assert.equal(r.what, '静态画面', line(w.rows)); assert.deepEqual([...new Set(w.rows.flatMap((q) => q.bad))], [], line(w.rows)); assert.ok(!w.rows.some((q) => q.what === '空')); assert.deepEqual(w.said, ['[run-map] 跳过：分包没下完']); return line(w.rows) }
    const said = line(w.rows), last = w.rows[w.rows.length - 1], bad = [...new Set(w.rows.flatMap((r) => r.bad))]
    assert.deepEqual(bad, [], said); assert.ok(!w.rows.some((r) => r.what === '空'), '屏上什么都没有：' + said)
    assert.deepEqual(w.rows.map((r) => r.what).filter((k, i, a) => k !== a[i - 1]), how === '路线图画不出来' ? ROAD.filter((k) => k !== '路线图') : ROAD, said)
    assert.ok(stamp(last) && last.place.i === 0, '替玩家盖了章：' + JSON.stringify(last)); assert.ok(Math.max(...w.rows.map((r) => r.gl)) <= 2, '同屏显卡画布多于两张')
    if (how === '路线图画不出来') assert.deepEqual(w.said, ['[run-map] 跳过：没有 WebGL']); else { assert.ok(w.said.length === 1 && /走了/.test(w.said[0]), w.said.join()); assert.ok(w.rows.filter((r) => r.what === '路线图').length >= 15, '路线图没演满 1.5 秒：' + said) }
    if (how === '一直点到护照') { await w.run(800); await w.tap(); await w.run(100); assert.equal((await w.look()).place.i, 1, '停过手再按要认') }
    assert.deepEqual(w.errs, []); return said
  } finally { await w.close() }
}
module.exports = (list) => test('最后一掷 → 结局 → 路线图 → 护照', { skip: has ? false : '没有 playwright' }, async (t) => {
  const b = await launch(); t.after(() => b.close())
  await Promise.all(list.map(([how, look, o]) => t.test(`${how}（${look}${o && o.frame ? '，每格慢 4 倍' : ''}${o && o.pack ? '，分包晚到' : ''}）`, async (q) => { q.diagnostic(await walk(b, how, { look, ...o })) })))
})
module.exports.HOW = HOW
