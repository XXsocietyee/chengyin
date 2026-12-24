'use strict'
// 守住先后：出发页 → 开局骰子、分点 → 第一章的开场（路线地图、章节门）→ 正文。故事页在开场放完以前一帧都不露。
// 三种网速，三种进法。每一条都把屏上依次是哪一层、第几毫秒印出来（时间线见 order.js）。
const test = require('node:test'), assert = require('node:assert/strict')
const { open, sleep } = require('./kit.js'), { watch, line } = require('./order.js')
const ms = (n) => new Promise((r) => setTimeout(r, n))   // 页面里的毫秒

/** 打开一页，走到点「出发」以前 */
async function door(o = {}) {
  const w = await open(Object.assign({ rolls: [15], stay: true }, o)), p = w.page
  p.data.lookOn = true; p._flyLayout = { path: [[0, 0], [1, 1]], stopPts: [[0, 0], [1, 1]] }
  const sel = p.selectComponent; p.selectComponent = (s) => (s === '#routeFly' ? { seek() {} } : sel(s))
  w.rows = watch(p); p.loadData(true)
  await w.until(() => p.data.storyIntro.show || p.data.chapterFull, '出发页')
  if (p.data.storyIntro.show) p.setData({ 'storyIntro.brief': true })
  return w
}
const fly = (w) => w.page.startStoryIntro()
/** 第一章的开场：先看路线地图，点「进入第一章」 */
async function map(w) { await w.until(() => w.page.data.routeFly.show, '路线地图'); await ms(2000); w.page.onRouteFlyGo() }
async function roll(w) {
  await w.until(() => w.scene === 'open', '开局', 9000); await w.tap('run-duel'); await w.until(() => w.run.start, '掷出')
  if (!w.run.start.final) await w.tap('run-duel', 1)
  await w.tap('run-duel'); await w.tap('run-open')
}
async function points(w) { await w.tap('run-points'); await w.until(() => w.run.stat, '分好点'); await w.tap('run-points') }
async function gate(w) { await w.until(() => w.page.data.chapterGate.show, '第一章的开场'); await ms(1500); w.page.continueChapterGate(); await w.until(() => w.page.data.order === 'read', '正文') }
/** 依次露过哪几层，空底不算 */
const seq = (w) => w.rows.map((r) => r.layer).filter((x) => x !== 'wait').filter((x, i, a) => x !== a[i - 1])
function check(t, w, want) {
  t.diagnostic(line(w.rows)); const s = seq(w); assert.deepEqual(s.slice(s.indexOf(want[0])), want)
  const first = w.rows.find((r) => r.layer === 'story'); if (first) assert.ok(first.n, '露出来的是空的一页')
  assert.deepEqual(w.rows.early, [], '返回钮或耳机先露了')
}
const ALL = ['brief', 'dice', 'fly', 'gate', 'story']

const NETS = [
  ['快', () => ({})],
  ['慢 3 秒', () => ({ slow: 3000 })],
]
for (const [name, net] of NETS) {
  test(`网${name}，新开一局`, async (t) => {
    const w = await door(net()); t.after(() => w.close()); fly(w); await roll(w); await points(w); await map(w); await gate(w); check(t, w, ALL)
  })
  test(`网${name}，掷完没分点就退出，再进接着分点`, async (t) => {
    const a = await door(net()); fly(a); await roll(a); await a.until(() => a.scene === 'points', '分点'); check(t, a, ['brief', 'dice']); const store = a.kept(); a.close()
    const b = await door(Object.assign(net(), { user: a.user, store })); t.after(() => b.close()); fly(b); await b.until(() => b.scene === 'points', '接着分点', 9000); await points(b); await map(b); await gate(b)
    check(t, b, ALL); assert.ok(!b.log.some((l) => /^POST .*\/start$/.test(l)), '又掷了一次')
  })
  test(`网${name}，第一章开场一半就退出，再进从开场的头开始`, async (t) => {
    const a = await door(net()); fly(a); await roll(a); await points(a); await map(a); await a.until(() => a.page.data.chapterGate.show, '开场'); check(t, a, ['brief', 'dice', 'fly', 'gate']); const store = a.kept(); a.close()
    const b = await door(Object.assign(net(), { user: a.user, store })); t.after(() => b.close()); fly(b); await map(b); await gate(b); check(t, b, ['brief', 'fly', 'gate', 'story'])
    const again = b.kept(); b.close(); const c = await door(Object.assign(net(), { user: a.user, store: again })); t.after(() => c.close()); fly(c); await c.until(() => c.page.data.order === 'read', '正文'); check(t, c, ['brief', 'story'])
  })
}

/** 断网：按钮版排在正文前面 */
async function press(w, t) { const d = () => w.page.data.dice; await w.until(() => d().plain && d().plain[0] && !d().wait && d().plain[0].btns[0].t === t, '按钮「' + t + '」', 20000); w.page.onPlainTap({ currentTarget: { dataset: { b: 0, i: 0 } } }) }
test('断网，新开一局：按钮版的骰子接上，也在正文前面', async (t) => {
  let off = true; const w = await door({ net: () => off }); t.after(() => w.close()); fly(w)
  await w.until(() => w.page.data.dice.plain, '按钮版', 20000); assert.equal(w.page.data.chapterParas.length, 0); off = false
  await press(w, '再试一次'); await press(w, '掷'); await press(w, '就这样分'); await map(w); await gate(w); check(t, w, ALL)
})
test('断网一会儿就好：开局自己再试上，不等换按钮版', async (t) => {
  let off = true; const w = await door({ net: () => off }); t.after(() => w.close()); fly(w); await ms(3000); assert.equal(w.scene, 'boot'); off = false
  const t0 = Date.now(); await w.until(() => w.scene === 'open', '自己接上开局', 9000); assert.ok(Date.now() - t0 < 2000, '一秒左右就该再试'); assert.equal(w.page.data.dice.plain, null)
  await roll(w); await points(w); await map(w); await gate(w); check(t, w, ALL)
})
test('换下一步时不先空一下：骰子出来以后出发页再盖一会儿', async (t) => {
  const w = await door(); t.after(() => w.close()); w.page.setData({ reducedMotion: false }); fly(w); await w.until(() => w.scene === 'open', '开局', 9000); assert.equal(w.page.data.storyIntro.out, false, '骰子还没画出来，出发页就淡了'); await w.until(() => !w.page.data.storyIntro.show, '出发页撤掉')
})
// 没开掷骰的主题照旧（master 的 startStoryIntro）：出发页先淡成空底，淡完了才出人物表、路线
const PLAIN = { dice: false, topic: 9 }, FADE = require('../../../pages/play/utils/reading-motion.js').READ_RISE_MS
/** 点「开始」，记下每一次变化时出发页、人物表、路线各在不在 */
function press0(w, o = {}) {
  const p = w.page, raw = p.setData, t0 = Date.now(), log = []; p.setData({ reducedMotion: !!o.calm })
  if (o.cast) { let over; p._castGate = (go) => { over = go; p.setData({ 'cast.bill.show': true }); return true }; w.leave = () => { p.setData({ 'cast.bill.show': false }); over() } }
  p.setData = function (d, cb) { raw.call(p, d, cb); const x = p.data; log.push({ at: Date.now() - t0, brief: x.storyIntro.show, out: x.storyIntro.out, cast: x.cast.bill.show, fly: x.routeFly.show, n: x.chapterParas.length, order: x.order }) }
  fly(w); return log
}
const together = (log) => log.filter((x) => x.brief && (x.fly || x.cast))
test('没开掷骰的主题点「开始」：出发页先淡成空底，再出路线', async (t) => {
  const w = await door(PLAIN); t.after(() => w.close()); const log = press0(w)
  assert.equal(w.page.data.storyIntro.out, true, '点了没有马上开始淡'); assert.equal(w.page.data.routeFly.show, false, '路线直接盖在出发页上')
  await w.until(() => w.page.data.routeFly.show, '路线'); assert.deepEqual(together(log), [], '出发页还在，路线就上来了')
  const up = log.find((x) => x.fly); assert.ok(up.at >= FADE - 20, '没淡完就出路线：' + up.at + ' 毫秒'); assert.ok(log.every((x) => !x.n && x.order !== 'read'), '底下露了正文')
})
test('没开掷骰、有人物表：先淡成空底，再出人物表，再出路线', async (t) => {
  const w = await door(PLAIN); t.after(() => w.close()); const log = press0(w, { cast: true })
  assert.equal(w.page.data.cast.bill.show, false, '人物表直接盖在出发页上'); await w.until(() => w.page.data.cast.bill.show, '人物表'); assert.equal(w.page.data.routeFly.show, false); w.leave()
  await w.until(() => w.page.data.routeFly.show, '路线'); assert.deepEqual(together(log), [])
})
test('没开掷骰、关了动效：不淡，出发页撤掉再出路线', async (t) => {
  const w = await door(PLAIN); t.after(() => w.close()); const log = press0(w, { calm: true })
  await w.until(() => w.page.data.routeFly.show, '路线'); assert.deepEqual(together(log), []); assert.ok(log.every((x) => !x.out))
})
test('断网，掷完退出再进；开场一半退出再进', async (t) => {
  let off = false; const a = await door({ net: () => off }); fly(a); await roll(a); let store = a.kept(); a.close()
  off = true; const b = await door({ net: () => off, user: a.user, store }); fly(b); await b.until(() => b.page.data.dice.plain, '按钮版', 20000); off = false
  await press(b, '再试一次'); await press(b, '就这样分'); await map(b); await b.until(() => b.page.data.chapterGate.show, '开场'); check(t, b, ['brief', 'dice', 'fly', 'gate']); store = b.kept(); b.close()
  off = true; const c = await door({ net: () => off, user: a.user, store }); t.after(() => c.close()); fly(c); await c.until(() => c.page.data.dice.plain, '按钮版', 20000); off = false; await press(c, '再试一次'); await map(c); await gate(c); check(t, c, ['brief', 'dice', 'fly', 'gate', 'story'])
})
test('分包没下来：按钮版也在正文前面', async (t) => {
  const pack = Promise.reject(new Error('没下来')); pack.catch(() => {}); const w = await door({ pack }); t.after(() => w.close()); fly(w); await press(w, '掷'); await press(w, '就这样分'); await map(w); await gate(w); check(t, w, ALL)
})

test('掷完拨过分法、没点「出发」就退出：再进回到分点那屏，不重掷，拨到哪还在哪；点了「出发」再退出，直接看路线地图', async (t) => {
  const bar = (w) => { const c = w.stage.c && w.stage.c.kids['run-points']; return c && c.data.ready ? c : null }, nums = (c) => c.data.cols.map((x) => x.n)
  const a = await door(); fly(a); await roll(a); await a.until(() => bar(a), '分点', 9000); const first = nums(bar(a)); bar(a).onAdd({ currentTarget: { dataset: { k: 'hp' } } }); const mine = nums(bar(a)); assert.notDeepEqual(mine, first, '没拨动'); const store = a.kept(); a.close()   // 直接关掉，没按返回
  const b = await door({ user: a.user, store }); fly(b); await b.until(() => bar(b), '回到分点', 9000); assert.deepEqual(nums(bar(b)), mine, '拨过的没留着'); check(t, b, ['brief', 'dice']); assert.ok(!b.log.some((l) => /^POST .*\/start$/.test(l)), '又掷了一次')
  await points(b); assert.deepEqual([b.run.stat.hp, b.run.stat.sta, b.run.stat.luck], mine, '交上去的不是拨的那份'); await b.until(() => b.page.data.routeFly.show, '路线地图'); const again = b.kept(); b.close()
  const c = await door({ user: a.user, store: again }); t.after(() => c.close()); fly(c); await map(c); await gate(c); check(t, c, ['brief', 'fly', 'gate', 'story'])
})
test('没开掷骰的主题：第一章的开场 → 正文，也不先露；再进不重放', async (t) => {
  const o = { dice: false, topic: 9 }, a = await door(o); fly(a); await map(a); await gate(a); check(t, a, ['brief', 'fly', 'gate', 'story']); const store = a.kept(); a.close()
  const b = await door(Object.assign({ user: a.user, store }, o)); t.after(() => b.close()); await b.until(() => b.page.data.order === 'read', '正文'); check(t, b, ['story'])
  await sleep(20); const n = b.rows.length; b.page.loadData(); await sleep(100); assert.ok(b.rows.slice(n).every((r) => r.layer === 'story'), '读着的时候重读一次，故事页闪了：' + line(b.rows))
})

test('没开掷骰的主题：停在第一章的开场就退出，再进直接回到开场，不回出发页、不再飞一遍', async (t) => {
  const o = { dice: false, topic: 9 }, a = await door(o); fly(a); await map(a); await a.until(() => a.page.data.chapterGate.show, '开场'); check(t, a, ['brief', 'fly', 'gate']); const store = a.kept(); a.close()
  const b = await door(Object.assign({ user: a.user, store }, o)); t.after(() => b.close()); await gate(b); check(t, b, ['gate', 'story']); assert.ok(!seq(b).some((x) => x === 'brief' || x === 'fly'), '又回到出发页或又飞了一遍：' + line(b.rows))
})

test('只有一处管先后：别处不许自己打开故事页', () => {
  const fs = require('node:fs'), path = require('node:path'), dir = path.join(__dirname, '../../../pages/play'), read = (f) => fs.readFileSync(path.join(dir, f), 'utf8')
  assert.match(read('index.js'), /openChapterFull\(\) \{\n {4}if \(this\._orderWait\(\)\) return;/)
  for (const f of ['utils/dice-run.js', 'utils/dice-plain.js', 'utils/dice-cover.js']) assert.ok(!/openChapterFull|showChapterGate/.test(read(f)), f + ' 自己打开了故事页')
  assert.match(read('index.wxml'), /class="chfull \{\{pfCls\}\} \{\{order && order !== 'read' \? 'is-wait' : ''\}\}/); assert.match(read('index.wxss'), /\.chfull\.is-wait \.chfull__stage/)
})
