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
test('换下一步时不先空一下：骰子出来以后出发页再盖一会儿；直接看地图的，地图挂上了才撤出发页', async (t) => {
  const w = await door(); t.after(() => w.close()); w.page.setData({ reducedMotion: false }); fly(w); await w.until(() => w.scene === 'open', '开局', 9000); assert.equal(w.page.data.storyIntro.out, false, '骰子还没画出来，出发页就淡了'); await w.until(() => !w.page.data.storyIntro.show, '出发页撤掉')
  const n = await door({ dice: false, topic: 9 }); t.after(() => n.close()); n.page.setData({ reducedMotion: false }); fly(n); assert.equal(n.page.data.routeFly.show, true); assert.equal(n.page.data.storyIntro.show, true); await n.until(() => !n.page.data.storyIntro.show, '出发页撤掉'); assert.equal(n.page.data.order, 'fly')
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

test('没开掷骰的主题：第一章的开场 → 正文，也不先露；再进不重放', async (t) => {
  const o = { dice: false, topic: 9 }, a = await door(o); fly(a); await map(a); await gate(a); check(t, a, ['brief', 'fly', 'gate', 'story']); const store = a.kept(); a.close()
  const b = await door(Object.assign({ user: a.user, store }, o)); t.after(() => b.close()); await b.until(() => b.page.data.order === 'read', '正文'); check(t, b, ['story'])
  await sleep(20); const n = b.rows.length; b.page.loadData(); await sleep(100); assert.ok(b.rows.slice(n).every((r) => r.layer === 'story'), '读着的时候重读一次，故事页闪了：' + line(b.rows))
})

test('只有一处管先后：别处不许自己打开故事页', () => {
  const fs = require('node:fs'), path = require('node:path'), dir = path.join(__dirname, '../../../pages/play'), read = (f) => fs.readFileSync(path.join(dir, f), 'utf8')
  assert.match(read('index.js'), /openChapterFull\(\) \{\n {4}if \(this\._orderWait\(\)\) return;/)
  for (const f of ['utils/dice-run.js', 'utils/dice-plain.js', 'utils/dice-cover.js']) assert.ok(!/openChapterFull|showChapterGate/.test(read(f)), f + ' 自己打开了故事页')
  assert.match(read('index.wxml'), /class="chfull \{\{pfCls\}\} \{\{order && order !== 'read' \? 'is-wait' : ''\}\}/); assert.match(read('index.wxss'), /\.chfull\.is-wait \.chfull__stage/)
})

/** 走到第一章的封面，动效开着；量尺寸给一份假的：滚动区中间在 422，章名和第一段在上面 */
async function cover(t, o = {}) {
  const w = await door(Object.assign({ dice: false, topic: 9 }, o)); t.after(() => w.close()); const p = w.page
  const rect = { '.chfull__scroll': { top: 0, height: 844, bottom: 844 }, '.chh': { top: 120, height: 60, bottom: 180 }, '.ch-cin__keep': { top: 200, height: 80, bottom: 280 }, '.chh__t': { left: 30, top: 140, width: 330, height: 31, bottom: 171 } }
  p.createSelectorQuery = () => { const r = [], q = { select: (s) => { q.s = s; return q }, in: () => q, selectAll: () => { q.s = ''; return q }, boundingClientRect(f) { const b = rect[q.s] || null; r.push([b, f]); return q }, fields(x, f) { r.push([null, f]); return q }, exec(f) { setImmediate(() => { r.forEach(([b, g]) => g && g(b)); if (f) f(r.map((x) => x[0])) }) } }; return q }
  p.setData({ reducedMotion: false, lookOn: true }); w.enter = []; const set = p.setData; p.setData = (a, cb) => { set(a, cb); if ('chEnter' in a) w.enter.push([p.data.chEnter, p.data.chShift, p.data.chLead]) }
  fly(w); await map(w); await w.until(() => p.data.chapterGate.show, '第一章的封面'); return w
}
const src = (f) => require('node:fs').readFileSync(require('node:path').join(__dirname, '../../..', f), 'utf8')
test('第一章：章名和第一段一出来就在最后的位置，一格不动；后到的只淡入', async (t) => {
  const w = await cover(t), p = w.page; assert.equal(p.data.chapterGate.first, true); p.continueChapterGate()
  await w.until(() => w.enter.some((e) => e[0] === 'go'), '后面的淡入'); const on = w.enter.filter((e) => e[0])
  assert.ok(on.length >= 4); assert.deepEqual(on.filter((e) => e[1] !== 0 || e[2] !== true), [], '先挪到屏幕中间再升上去了')
  const css = src('pages/play/index.wxss'), at = css.indexOf('.chfull.ch-lead .ch-li'); assert.ok(at > css.lastIndexOf('.chfull.ch-cin--go .chh'), '要排在 ch-cin 那几条后面才压得住')
  assert.match(css.slice(at), /^[^}]*\.chh, [^}]*\.ch-cin__keep, [^}]*\.ch-cin__hide, [^}]*\.ch-route, [^}]*\{ transform: none; \}/)
  assert.equal(p.data.order, 'read'); assert.equal(p._orderEnter(), false, '后面的章照旧')
})
