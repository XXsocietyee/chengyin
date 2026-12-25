'use strict'
// 真页面走到结尾那颗骰子前。GAP_PAGE=老代码的 tests/playrun/story-page/kit.js 就拿老代码走
const { open, sleep } = require(process.env.GAP_PAGE || '../story-page/kit.js')
/** 从头走到结尾那颗骰子前 */
async function toEnd(w) {
  await w.enter(); await w.tap('run-duel'); await w.until(() => w.run.start, '开局'); if (!w.run.start.final) await w.tap('run-duel', 1)
  await w.tap('run-duel'); await w.tap('run-open'); await w.tap('run-points'); await w.until(() => w.run.stat, '分点'); await w.tap('run-points'); await w.until(() => w.scene === 'story', '故事')
  const go = async (kind) => { for (let i = 0; i < 20 && w.run.canRoll !== kind; i += 1) { if (w.scene === 'ball') { await w.tap('run-ball'); await w.until(() => w.scene === 'story', '回故事') } else await w.stop() } await sleep(150) }
  await go('mid'); w.page.onDiceAct({ detail: { type: 'open-roll', payload: { kind: 'mid', from: null } } }); await w.until(() => w.scene === 'duel', '路上那颗'); await w.tap('run-duel'); await w.until(() => w.run.mid, '掷出'); if (!w.run.mid.final) await w.tap('run-duel', 1); await w.tap('run-duel'); await w.until(() => w.scene === 'story', '回故事')
  await go('end')
  w.page.onDiceAct({ detail: { type: 'open-roll', payload: { kind: 'end', from: null } } }); await w.until(() => w.scene === 'duel', '掷骰')
}
module.exports = { open, sleep, toEnd }
