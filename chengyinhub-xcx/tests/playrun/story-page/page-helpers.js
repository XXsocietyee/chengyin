'use strict'
const assert = require('node:assert/strict')
const { walkStep, sleep } = require('./kit.js')
const runs = (w) => w.log.filter((l) => l.includes('/check/run/'))

async function opening(w) {
  await w.enter(); await w.tap('run-duel'); await w.until(() => w.run.start, '开局掷出')
  if (!w.run.start.final) await w.tap('run-duel', 1)
  await w.tap('run-duel'); await w.tap('run-open'); await w.tap('run-points'); await w.until(() => w.run.stat, '分好点'); await w.tap('run-points')
  await w.until(() => w.scene === 'story', '进故事')
}
async function to(w, till) { let g = 0; while (!till(w.run)) { assert.ok(g++ < 20, '走不到'); await walkStep(w) } await sleep(150) }

/** 走到路上那一掷，掷完回到故事 */
async function mid(w) {
  await to(w, (r) => r.canRoll === 'mid'); w.page.onDiceAct({ detail: { type: 'open-roll', payload: { kind: 'mid', from: null } } }); await w.until(() => w.scene === 'duel', '掷骰')
  await w.tap('run-duel'); await w.until(() => w.run.mid, '掷出'); if (!w.run.mid.final) await w.tap('run-duel', 1); await w.tap('run-duel'); await w.until(() => w.scene === 'story', '回故事')
}

module.exports = { runs, opening, to, mid }
