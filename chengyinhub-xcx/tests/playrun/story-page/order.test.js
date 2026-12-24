'use strict'
// 业主 12-23 定的先后：点开始 → 掷骰、分点 → 第一章的开场（飞越路线、章节门）→ 第一章的字 → 故事页。
// 守一条：开场放完以前，故事页一帧都不露。每次写数据以后都照 wxml 的条件算一遍「现在看不看得见故事页」。
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const { open, sleep, X } = require('./kit.js')

/** 盖住它的东西一样都没有，故事页就是露着的 */
const bare = (d) => d.chapterFull && !d.storyHold && !d.chapterGate.show && !d.routeFly.show && !d.storyIntro.show
/** 从进页起记每一次变化：什么时候露、露的时候开场放到哪了 */
function watch(w) {
  const seen = [], p = w.page, set = p.setData; let gone = false
  p.setData = (patch, cb) => { set(patch, cb); if (p.data.chapterGate.show) gone = true; const b = !!bare(p.data); if (!seen.length || seen[seen.length - 1].b !== b) seen.push({ b, gone, paras: p.data.chapterParas.length, scene: p.data.dice && p.data.dice.scene, cin: p.data.chEnter }) }
  return seen
}
async function begin(w) { w.page.loadData(true); await sleep(30); if (w.page.data.storyIntro.show) { w.page.setData({ reducedMotion: false }); w.page.startStoryIntro() } }
async function rolls(w) {
  await w.tap('run-duel'); await w.until(() => w.run.start, '开局掷出'); if (!w.run.start.final) await w.tap('run-duel', 1)
  await w.tap('run-duel'); await w.tap('run-open'); await w.tap('run-points'); await w.until(() => w.run.stat, '分好点'); await w.tap('run-points')
}
async function gate(w) { await w.until(() => w.page.data.chapterGate.show || w.page.data.routeFly.show, '第一章的开场', 9000); if (w.page.data.routeFly.show) { w.page.onRouteFlyGo(); await w.until(() => w.page.data.chapterGate.show, '章节门') } }
const first = (seen) => seen.find((s) => s.b)

test('有掷骰：掷完、分完才放第一章的开场，开场收了故事页才露', async (t) => {
  const w = await open({ rolls: [15] }); t.after(() => w.close()); const seen = watch(w)
  await begin(w); await w.until(() => w.scene === 'open', '开局'); assert.equal(first(seen), undefined, '掷骰前露了故事页'); assert.equal(w.page.data.chapterGate.show, false, '章节门抢在掷骰前面')
  await rolls(w); await gate(w); assert.equal(first(seen), undefined, '开场没放完就露了故事页')
  w.page.continueChapterGate(); await w.until(() => first(seen), '故事页出来', 9000)
  assert.equal(first(seen).gone, true); assert.ok(first(seen).paras, '露出来的是空页')
})

test('没有掷骰：开场收了故事页才露', async (t) => {
  const w = await open({ topic: 9, dice: false }); t.after(() => w.close()); const seen = watch(w)
  await begin(w); await gate(w); assert.equal(first(seen), undefined, '开场没放完就露了故事页')
  w.page.continueChapterGate(); await w.until(() => first(seen), '故事页出来', 9000); assert.equal(first(seen).gone, true)
})

test('门收起来以后量不到正文：盖板自己揭，不会一直盖着', async (t) => {
  const w = await open({ topic: 9, dice: false }); t.after(() => w.close())
  await begin(w); await gate(w); w.page._runChapterEntrance = () => {}; w.page.continueChapterGate()
  await w.until(() => !w.page.data.storyHold, '揭开', 9000)
})

test('开场看过的重进：不再放门，故事页直接出来', async (t) => {
  const a = await open({ topic: 9, dice: false }); await begin(a); await gate(a); a.page.continueChapterGate(); await a.until(() => !a.page.data.storyHold, '揭开', 9000); const store = a.kept(); a.close()
  const b = await open({ user: a.user, topic: 9, dice: false, store }); t.after(() => b.close()); await b.enter(); await b.until(() => bare(b.page.data), '故事页', 9000); assert.equal(b.page.data.chapterGate.show, false)
})

test('盖板真的画在故事页上面、骰子和门下面', () => {
  const wxml = fs.readFileSync(path.join(X, 'pages/play/index.wxml'), 'utf8'), css = fs.readFileSync(path.join(X, 'pages/play/index.wxss'), 'utf8')
  assert.match(wxml, /<view wx:if="\{\{storyHold\}\}" class="story-hold"/); assert.ok(wxml.indexOf('class="story-hold"') < wxml.indexOf('class="dice-stage')); assert.match(css, /\.story-hold \{[^}]*z-index: 107;[^}]*background: var\(--lk-bg/)
})
