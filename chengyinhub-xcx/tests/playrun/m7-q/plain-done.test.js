'use strict'
// 没开掷骰的主题：题用新画面做，做完以后故事那一页和 master 逐节点一样，四套外观各一次。
// 对照在 plain-done.master.json：master fd13c067 的 pages/play/index.wxml 用同一份页面数据展开录的。重录：MASTER_WXML=<那份 index.wxml> node plain-done.test.js
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const { open, sleep } = require('./kit.js'), { page, pick } = require('../../lib/wxml-nodes.js'), { playWxml } = require('../../lib/play-wxml.js')
const FILE = path.join(__dirname, 'plain-done.master.json'), FROM = process.env.MASTER_WXML, LOOKS = { 星尘: 'STARDUST', 纸本: 'PAPER', 末世: 'SURVIVAL', 城市: 'CYBER' }
const now = page(playWxml()), old = FROM ? page(fs.readFileSync(FROM, 'utf8')) : null, saved = FROM ? {} : JSON.parse(fs.readFileSync(FILE, 'utf8'))
/** 正文的每一段、翻回的前几章里的每一样。外面那层列表壳是别的改动带的，不比 */
const story = (nodes) => JSON.parse(JSON.stringify({ 正文: pick(nodes, 'chfull__para'), 前几章: pick(nodes, 'chprior__w') }))

async function solve(w, n) {
  await w.start(n); await w.give('choice', true); await w.until(() => w.ph === 'read', '读回复'); await w.go()
  await w.until(() => w.page.data.r5Verdict.show, '配图那一屏'); w.page.closeR5Verdict(); await w.until(() => w.done.has(n), '走完')
}
for (const [name, style] of Object.entries(LOOKS)) test(name + '：做完题以后，故事里每个节点和 master 一样', async (t) => {
  const w = await open({ r5: true, look: { style, palette: 'DEFAULT' } }), p = w.page, luck = Math.random; t.after(() => { Math.random = luck; w.close() }); Math.random = () => 0.5; await w.enter()   // 逐字入场的散落是随机的，固定住才比得了
  assert.match(p.data.lookClass, new RegExp('look--' + style.toLowerCase())); assert.equal(p.data.dice.on, false)
  const same = (at) => { const k = name + ' ' + at; if (old) saved[k] = story(old(p.data)); assert.deepEqual(story(now(p.data)), saved[k], k) }
  await solve(w, 1); await w.at(2); await sleep(900); same('做完第 1 站')
  const card = pick(now(p.data), 'nxd'); assert.equal(card.length, 1); assert.equal(card[0][1].catchtap, 'onDoneStopTap'); assert.equal(typeof p.onDoneStopTap, 'function'); assert.match(JSON.stringify(card), /第 1 站 · 已完成/); assert.match(card[0][1]['aria-label'], /第1站/)
  await solve(w, 2); await sleep(300); if (p._chapterTrailNext) p.onStoryDone(); await w.at(3); await sleep(900)
  const back = p.data.chapterPrior[0]; assert.ok(back, '没有前一章'); if (back.fold) { p.onPriorUnfold({ currentTarget: { dataset: { id: back.id } } }); await sleep(200) }
  assert.equal(pick(now(p.data), 'nxd').length, 2); same('翻回第一章')
})
if (FROM) process.on('exit', () => fs.writeFileSync(FILE, JSON.stringify(saved, null, 1) + '\n'))

test('没开掷骰：成品图收进完成卡上的勾，缩到勾那么宽', async (t) => {
  const w = await open({}), p = w.page; t.after(() => w.close()); await w.enter(); await w.start(1); await w.give('choice', true)
  const q = p.createSelectorQuery, box = { top: 0, left: 0, width: 390, height: 844, scrollTop: 0, node: { scrollTo() {} } }
  p.createSelectorQuery = () => { const r = []; let s = ''; const a = { in: () => a, select: (x) => { s = x; return a }, selectAll: (x) => { s = x; return a }, scrollOffset: () => a, exec(cb) { setImmediate(() => cb(r)) },
    fields() { r.push(s === '.nxd' ? [{ dataset: { nodeid: 9009 }, top: 20, height: 90, width: 340, left: 25 }, { dataset: { nodeid: 9001 }, top: 220, height: 90, width: 340, left: 25 }] : s === '.chfull__scroll' ? box : []); return a },
    boundingClientRect() { r.push(s === '.nxd__ok' ? [{ top: 60, left: 41, width: 21, height: 21 }, { top: 265, left: 41, width: 21, height: 21 }] : null); return a } }; return a }
  t.after(() => { p.createSelectorQuery = q })
  await w.until(() => (p._quizNow || {}).read, '读回复')   // 外壳自己那条先到（这里没有画布，它报不出位置），再补一条带位置的
  p.onQuizAct({ detail: { type: 'read', payload: { text: '', at: { x: 0, y: 0, w: 210, h: 105 } } } })
  await w.until(() => w.shell.data.data.home, '量好落点'); assert.deepEqual(w.shell.data.data.home, { x: 51.5 - 10.5, y: 275.5 - 5.25, w: 21 })
})
