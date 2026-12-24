'use strict'
// 每一屏停着的时候：切后台 5 秒再回来，不跳、不重放；按返回离开再进来，回到该回的那一屏。
const test = require('node:test'), assert = require('node:assert/strict')
const { visit, legs, again, back, ms, screenOf } = require('./screens.js'), { tell } = require('./screens-table.js')
const NAMES = ['open', 'points', 'map', 'gate', 'read', 'next', 'mid', 'side', 'pet', 'end', 'tale', 'passport']
const HERE = { solo: 'ending', last: 'ending', over: 'gate', gate2: 'gate' }   // 停的地方 → 屏名，没写的同名
// 按返回：先回到哪几屏，再进来是哪一屏。骰子、球、题、宠物都先回故事；结尾、护照先回结局正文
const BACK = {
  open: [[], 'open'], points: [[], 'points'], fly: [[], 'fly'], gate: [[], 'fly'], story: [[], 'story'], over: [[], 'gate'], gate2: [[], 'gate'],
  duel: [['story'], 'story'], ball: [['story'], 'ball'], quiz: [['story'], 'story'], pet: [['story'], 'story'],
  solo: [['tale'], 'tale'], tale: [[], 'tale'], last: [['tale'], 'ending'], passport: [['tale'], 'ending'],
}
/** 每一屏只停一次。seen：先记下停过了 */
const once = (did, f) => async (w, name) => { if (did.includes(name)) return; await f(w, name, () => did.push(name)); if (!did.includes(name)) did.push(name) }

module.exports = (style) => {
  test(`${style} 每一屏停着切后台 5 秒`, async (t) => {
    const did = [], rows = [], bad = []
    const at = once(did, async (w, name) => {
      const here = HERE[name] || name, kids = () => (w.stage.c ? Object.entries(w.stage.c.kids) : [])
      assert.equal(screenOf(w.page.data), here, '没停在 ' + name)
      if (name !== 'ball') await ms(300)   // 球自己会补满：一出来就切走
      const n = rows.at.length, was = kids(), posts = w.log.length
      w.hide(); await ms(5000); w.show(); if (name !== 'ball') await ms(1500)
      if (rows.at.length !== n) bad.push(name + ' 跳了：' + rows.at.slice(n).join(' → '))
      const now = new Map(kids()); was.forEach(([k, c]) => { if (now.get(k) !== c) bad.push(name + ' 重放了 ' + k) })
      if (w.log.slice(posts).some((l) => /^POST .*\/check\/run\//.test(l) && name !== 'ball')) bad.push(name + ' 自己往下做了')
    })
    const w = await visit({ style, at }, rows); t.after(() => w.close()); try { await legs(w, NAMES) } finally { tell(t, rows) }
    assert.deepEqual(bad, []); assert.deepEqual(did.slice().sort(), Object.keys(BACK).sort())
  })

  test(`${style} 每一屏按返回，再进来`, async (t) => {
    const did = [], got = {}, serve = (r) => !did.includes('ball') && /\/check\/run\/heal$/.test(r.url)   // 这里没有画布，球一出来就自己补满：先不给它回话，退出时才真的还没补
    const at = once(did, async (w, name, seen) => {
      assert.equal(screenOf(w.page.data), HERE[name] || name, '没停在 ' + name)
      const path = await back(w); seen(); const rows = await again(w), to = BACK[name][1]
      await w.until(() => screenOf(w.page.data) === to, name + ' 退出再进，回到 ' + to, 20000).catch(() => {})
      got[name] = [path, [...rows]]; if (name !== 'ball') { await ms(1000); got[name][1] = [...rows] }
    })
    const w = await visit({ style, at, serve }, []); t.after(() => w.close()); try { await legs(w, NAMES) } finally { t.diagnostic(JSON.stringify(got)) }
    assert.deepEqual(got, Object.fromEntries(did.map((k) => [k, [BACK[k][0], [BACK[k][1]]]]))); assert.deepEqual(did.slice().sort(), Object.keys(BACK).sort())
    // 走完了再进来的：从最后一屏退回结局正文，点「完成」还到得了护照；没写结局、没有可讲的，也不是空的一页
    const d = () => w.page.data; w.page.openLeaveConfirm(); await w.until(() => screenOf(d()) === 'tale', '退回结局正文'); w.page.onStoryDone(); await w.until(() => w.scene === 'passport', '又到护照')
    w.o.ending = null; await again(w); await w.until(() => w.scene === 'ending', '最后一屏'); w.page.openLeaveConfirm(); await w.until(() => w.scene === 'read', '退回正文'); await ms(1500)
    assert.equal(d().dice.veil, false, '正文一直盖着'); assert.ok(d().chapterParas.length)
  })
}
