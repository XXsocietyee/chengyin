'use strict'
// 一屏不许少、不许多、不许乱：四套主题，第一次玩、切后台、点两下、减弱动态，从点「开始」走到最后一屏，每屏的先后逐个对。
const test = require('node:test'), assert = require('node:assert/strict')
const { visit, legs, LEGS } = require('./screens.js')
const OPEN = ['open', 'points', 'fly', 'gate', 'story']                  // 没有出发页：开局骰子 → 分点 → 路线图 → 第一章开场 → 故事
const WALK = ['gate', 'story', 'gate', 'story', 'gate', 'ball', 'story']          // 后三章各有一扇门；路上体力见底补一次
const END = ['duel', 'ending', 'tale', 'ending', 'passport']                      // 最后一掷 → 收尾那句 → 结局讲完 → 最后一屏 → 护照，演完回票夹
const ALL = [...OPEN, ...WALK, ...END], names = Object.keys(LEGS)
const tell = (t, rows) => t.diagnostic(rows.at.map((x) => x.join(' ')).join(' → '))

const WAYS = { 第一次玩: {}, 减弱动态: { reduced: true }, 每一下都点两下: { twice: true }, 每一下点完都切后台再回来: { away: true } }
module.exports = (style) => {
  for (const [way, o] of Object.entries(WAYS)) test(`${style} ${way}`, async (t) => {
    const rows = [], w = await visit({ style, ...o }, rows); t.after(() => w.close()); try { await legs(w, names) } finally { tell(t, rows) }
    assert.deepEqual([...rows], ALL)
  })
}
