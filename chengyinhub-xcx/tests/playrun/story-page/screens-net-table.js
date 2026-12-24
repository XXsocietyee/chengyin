'use strict'
// 每一屏的先后，两种不顺的：开局没连上；分点、第一章开场、故事里各退出一次再进。都要走到护照，后面和有网、不退出时一屏不差。
const test = require('node:test'), assert = require('node:assert/strict')
const { visit, legs, again, back } = require('./screens.js'), { OPEN, WALK, END, tell } = require('./screens-table.js')
const LATER = ['mid', 'end', 'tale', 'passport'], starts = (w) => w.log.filter((l) => /^POST .*\/start$/.test(l)).length

module.exports = (style) => {
  for (const [way, o] of Object.entries({ 断网: {}, '断网，减弱动态': { reduced: true } })) test(`${style} ${way}：开局换成按钮版，后面自己换回真骰子`, async (t) => {
    let off = true
    const rows = [], w = await visit({ style, net: () => off, ...o }, rows); t.after(() => w.close())
    try {
      await w.until(() => w.page.data.dice.plain, '按钮版', 30000); assert.equal(w.page.data.chapterParas.length, 0, '正文先露了'); off = false
      await legs(w, ['plain', 'map', 'gate', ...LATER])
    } finally { tell(t, rows) }
    assert.deepEqual([...rows], ['plain', ...OPEN.slice(2), ...WALK, ...END])
  })

  test(`${style} 刚换回真骰子又断了：还是按钮版，点「再试一次」接得上，不自己来回换`, async (t) => {
    let off = true, cut = true   // cut：分好点那一下交上去了，紧跟着又断
    const cutNow = () => cut && w.log.some((l) => l.endsWith('/run/points')) && !w.log[w.log.length - 1].endsWith('/run/points')
    const rows = [], w = await visit({ style, net: () => off || cutNow() }, rows), d = () => w.page.data.dice; t.after(() => w.close())
    await w.until(() => d().plain, '按钮版', 30000); off = false; await legs(w, ['plain'])
    await legs(w, ['map', 'gate']); await w.until(() => d().lost && (d().plain || []).length, '又换成按钮版', 30000); cut = false
    w.page.onPlainTap({ currentTarget: { dataset: { b: 0, i: 0 } } }); await w.until(() => d().plain && !d().plain.length, '按钮版读到了'); await w.until(() => !d().wait, '读完')
    assert.equal(d().ready, false, '又自己换了'); w.page.onDiceAgain(); await w.until(() => w.scene === 'story', '真骰子')
    await legs(w, LATER); assert.deepEqual([...rows], ['plain', ...OPEN.slice(2), ...WALK, ...END])
  })

  test(`${style} 接着玩：做过的不重放，没做完的从那一屏的头开始，走到护照`, async (t) => {
    const first = [], w = await visit({ style }, first), seen = [first]; t.after(() => { seen.forEach((rows) => tell(t, rows)); w.close() })
    const leave = async () => { assert.deepEqual(await back(w), []); seen.push(await again(w)) }
    await legs(w, ['open']); await leave()                                                        // 停在分点
    await legs(w, ['points', 'map']); await w.until(() => w.page.data.chapterGate.show, '第一章的开场'); await leave()   // 停在第一章的门前
    await legs(w, ['map', 'gate', 'read']); await leave()                                          // 停在故事里，一站没走
    await legs(w, ['read']); await w.stop(); await legs(w, ['read']); await leave()                  // 走过一站
    await legs(w, ['read', ...LATER])
    assert.equal(starts(w), 0, '又掷了一次')
    assert.deepEqual(seen.map((rows) => [...rows]), [['open', 'points'], ['points', 'fly', 'gate'], ['fly', 'gate', 'story'], ['story'], ['story', ...WALK, ...END]])
  })
}
