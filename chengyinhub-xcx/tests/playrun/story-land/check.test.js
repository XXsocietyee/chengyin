'use strict'
// 第 62、63 条在这一支上核：新玩家第一题以前就问定位，用这套外观的弹窗，背后是故事不是老站卡；第二章做完不跳回最上面；最后一站做完，接下来要露全的是结尾那颗骰子。
const test = require('node:test'), assert = require('node:assert/strict')
const { road, sleep, X } = require('./kit.js')
for (const l of ['stardust', 'paper', 'survival', 'cyber']) test(l + '：第一题以前问定位，背后是故事，问完进度和下一站都对', async (t) => {
  const w = await road({ look: { style: l.toUpperCase(), palette: 'DEFAULT' }, lookClass: 'look--' + l + ' look-dice' }), p = w.page, seen = []; t.after(() => w.close())
  global.wx.showModal = (m) => { const d = p.data; seen.push({ title: m.title, quiz: !!(w.shell && w.shell.data.on), old: d.sheet.show || d.screen === 'gamePlay' || !!(d.kitStart || {}).show, story: d.chapterFull && d.order === 'read', stop: d.dice.seat && d.dice.seat.id }); setTimeout(() => m.success({ confirm: true }), 200) }
  await w.go(); assert.deepEqual(seen, [{ title: '开启定位', quiz: false, old: false, story: true, stop: 9001 }]); assert.equal(p.data.sheet.show, false); assert.equal(p._quizNow.nodeId, '9001'); assert.equal(p.data.doneCount, 0); assert.ok(!p.data.dice.sum)
  await w.give('choice', true); await w.read(); w.shell.onNext(); await w.until(() => w.done.has(1) && p.data.nodes[0].done, '走完'); await sleep(80); assert.equal(p.data.nextNode.nodeId, 9002); assert.equal(p.data.dice.seat.id, 9002); assert.equal(seen.length, 1, '又问了一次')
})
test('第二章做完：留在原地往下走，不跳回最上面', async (t) => {
  const w = await road({}); t.after(() => w.close()); await w.past(3); await w.go(); await w.give('choice', true); await w.read(); await sleep(60); const top = w.box.top; assert.ok(top > 200); const f = w.film(); w.lag = 600; w.shell.onNext(); await w.until(() => w.done.has(4) && w.page.data.nodes[3].done, '走完', 9000); await sleep(200)
  f.stop().forEach((x) => assert.ok(x.top > 200, w.line(f.l)))
})
test('最后一站做完：正文往下带的目标是结尾那颗骰子；滚动只有 _quizLead 一处', async (t) => {
  const w = await road({ rolls: [15, 19, 18] }), p = w.page; t.after(() => w.close())
  for (let i = 1; i < 8; i += 1) {
    await w.stop('choice'); if (w.run.canRoll !== 'mid') continue   // 路上那颗先掷掉，不然先露的是它
    p.onDiceAct({ detail: { type: 'open-roll', payload: { kind: 'mid', from: null } } }); await w.until(() => w.scene === 'duel', '掷骰'); await w.tap('run-duel'); await w.until(() => w.run.mid, '掷出'); if (!w.run.mid.final) await w.tap('run-duel', 1); await w.tap('run-duel'); await w.until(() => w.scene === 'story', '回故事')
  }
  await sleep(200)
  await w.until(() => w.scene === 'duel' || w.scene === 'story', '故事'); if (p._chapterTrailNext) { p.onStoryDone(); await w.until(() => !p._chapterTrailNext, '最后一章'); await w.door() }
  await w.go(); await w.give('choice', true); await w.read(); w.shell.onNext(); await w.until(() => w.done.has(8), '走完', 9000)
  if (w.run.zero.includes('sta')) { await w.until(() => w.scene === 'ball', '体力空着，恢复球自己出来', 6000); await w.tap('run-ball'); await w.until(() => !w.run.zero.length && w.scene === 'story', '恢复好') }
  await w.until(() => p.data.dice.end, '结尾那颗', 9000); await w.until(() => p._quizLed, '落稳', 3000)
  assert.deepEqual(p._quizAhead(), { in: ['#diceEnd'], sel: '.sd-end__at' }); assert.equal(p.data.sheet.show, false)
  assert.equal(require('node:child_process').spawnSync('grep', ['-rl', '_quizNext', X + '/pages'], { encoding: 'utf8' }).stdout, '')
})
