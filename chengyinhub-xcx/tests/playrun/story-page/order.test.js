'use strict'
// 守住先后：开局骰子、分点（开了掷骰没有出发页；没开的先出发页） → 第一章的开场（路线地图、章节门）→ 正文。故事页在开场放完以前一帧都不露。
// 三种网速，三种进法。每一条都把屏上依次是哪一层、第几毫秒印出来（时间线见 order.js）。
const test = require('node:test'), assert = require('node:assert/strict')
const { open, sleep } = require('./kit.js'), { watch, line } = require('./order.js')
const ms = (n) => new Promise((r) => setTimeout(r, n))   // 页面里的毫秒

/** 打开一页，走到点「出发」以前 */
async function door(o = {}) {
  const w = await open(Object.assign({ rolls: [15], stay: true }, o)), p = w.page
  p.data.lookOn = true; p._flyLayout = { path: [[0, 0], [1, 1]], stopPts: [[0, 0], [1, 1]] }
  p._introSkip = () => ({ show: false, brief: true })   // 配了外观、有路线可看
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
  t.diagnostic(line(w.rows)); const s = seq(w); if (w.page.data.dice.on) assert.ok(!s.includes('brief'), '开了掷骰还出「看路线，出发」'); assert.deepEqual(s.slice(s.indexOf(want[0])), want)
  const first = w.rows.find((r) => r.layer === 'story'); if (first) assert.ok(first.n, '露出来的是空的一页')
  assert.deepEqual(w.rows.early, [], '返回钮或耳机先露了')
}
const ALL = ['dice', 'fly', 'gate', 'story']

const NETS = [
  ['快', () => ({})],
  ['慢 3 秒', () => ({ slow: 3000 })],
]
for (const [name, net] of NETS) {
  test(`网${name}，新开一局`, async (t) => {
    const w = await door(net()); t.after(() => w.close()); fly(w); await roll(w); await points(w); await map(w); await gate(w); check(t, w, ALL)
  })
  test(`网${name}，掷完没分点就退出，再进接着分点`, async (t) => {
    const a = await door(net()); fly(a); await roll(a); await a.until(() => a.scene === 'points', '分点'); check(t, a, ['dice']); const store = a.kept(); a.close()
    const b = await door(Object.assign(net(), { user: a.user, store })); t.after(() => b.close()); fly(b); await b.until(() => b.scene === 'points', '接着分点', 9000); await points(b); await map(b); await gate(b)
    check(t, b, ALL); assert.ok(!b.log.some((l) => /^POST .*\/start$/.test(l)), '又掷了一次')
  })
  test(`网${name}，第一章开场一半就退出，再进从开场的头开始`, async (t) => {
    const a = await door(net()); fly(a); await roll(a); await points(a); await map(a); await a.until(() => a.page.data.chapterGate.show, '开场'); check(t, a, ['dice', 'fly', 'gate']); const store = a.kept(); a.close()
    const b = await door(Object.assign(net(), { user: a.user, store })); t.after(() => b.close()); fly(b); await map(b); await gate(b); check(t, b, ['fly', 'gate', 'story'])
    const again = b.kept(); b.close(); const c = await door(Object.assign(net(), { user: a.user, store: again })); t.after(() => c.close()); fly(c); await c.until(() => c.page.data.order === 'read', '正文'); check(t, c, ['story'])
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
  await press(b, '再试一次'); await press(b, '就这样分'); await map(b); await b.until(() => b.page.data.chapterGate.show, '开场'); check(t, b, ['dice', 'fly', 'gate']); store = b.kept(); b.close()
  off = true; const c = await door({ net: () => off, user: a.user, store }); t.after(() => c.close()); fly(c); await c.until(() => c.page.data.dice.plain, '按钮版', 20000); off = false; await press(c, '再试一次'); await map(c); await gate(c); check(t, c, ['dice', 'fly', 'gate', 'story'])
})
test('分包没下来：按钮版也在正文前面', async (t) => {
  const pack = Promise.reject(new Error('没下来')); pack.catch(() => {}); const w = await door({ pack }); t.after(() => w.close()); fly(w); await press(w, '掷'); await press(w, '就这样分'); await map(w); await gate(w); check(t, w, ALL)
})

test('掷完拨过分法、没点「出发」就退出：再进回到分点那屏，不重掷，拨到哪还在哪；点了「出发」再退出，直接看路线地图', async (t) => {
  const bar = (w) => { const c = w.stage.c && w.stage.c.kids['run-points']; return c && c.data.ready ? c : null }, nums = (c) => c.data.cols.map((x) => x.n)
  const a = await door(); fly(a); await roll(a); await a.until(() => bar(a), '分点', 9000); const first = nums(bar(a)); bar(a).onAdd({ currentTarget: { dataset: { k: 'hp' } } }); const mine = nums(bar(a)); assert.notDeepEqual(mine, first, '没拨动'); const store = a.kept(); a.close()   // 直接关掉，没按返回
  const b = await door({ user: a.user, store }); fly(b); await b.until(() => bar(b), '回到分点', 9000); assert.deepEqual(nums(bar(b)), mine, '拨过的没留着'); check(t, b, ['dice']); assert.ok(!b.log.some((l) => /^POST .*\/start$/.test(l)), '又掷了一次')
  await points(b); assert.deepEqual([b.run.stat.hp, b.run.stat.sta, b.run.stat.luck], mine, '交上去的不是拨的那份'); await b.until(() => b.page.data.routeFly.show, '路线地图'); const again = b.kept(); b.close()
  const c = await door({ user: a.user, store: again }); t.after(() => c.close()); fly(c); await map(c); await gate(c); check(t, c, ['fly', 'gate', 'story'])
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
  assert.match(read('index.wxml'), /class="chfull \{\{pfCls\}\} \{\{dice\.on && timeBanner \? 'is-bar' : ''\}\} \{\{order && order !== 'read' \? 'is-wait' : ''\}\}/); assert.match(read('index.wxss'), /\.chfull\.is-wait \.chfull__stage/)
})

/** 走到第一章的封面，动效开着；量尺寸给一份假的：滚动区中间在 422，章名和第一段在上面 */
async function cover(t, o = {}) {
  const w = await door(Object.assign({}, o, { dice: false, topic: 9 })); t.after(() => w.close()); const p = w.page
  const rect = { '.chfull__scroll': { top: 0, height: 844, bottom: 844 }, '.chh': { top: 120, height: 60, bottom: 180 }, '.ch-cin__keep': { top: 200, height: 80, bottom: 280 }, '.chh .chh__t': { left: 30, top: 140, width: 330, height: 31, bottom: 171 } }
  p.createSelectorQuery = () => { const r = [], q = { select: (s) => { q.s = s; return q }, in: () => q, selectAll: () => { q.s = ''; return q }, boundingClientRect(f) { const b = rect[q.s] || null; r.push([b, f]); return q }, fields(x, f) { r.push([null, f]); return q }, exec(f) { setImmediate(() => { r.forEach(([b, g]) => g && g(b)); if (f) f(r.map((x) => x[0])) }) } }; return q }
  p.setData({ reducedMotion: false, lookOn: true }); w.enter = []; const set = p.setData; p.setData = (a, cb) => { set(a, cb); if ('chEnter' in a) w.enter.push([p.data.chEnter, p.data.chShift, p.data.chLead]) }
  fly(w); await w.until(() => p.data.routeFly.show, '路线地图'); if (o.dice !== false) p.setData({ 'dice.on': true })   // 骰子已经掷完了的那一局
  w.boots = 0; const boot = p._playBoot; p._playBoot = function () { w.boots++; return boot.call(this) }
  await map(w); await w.until(() => p.data.chapterGate.show, '第一章的封面'); return w
}
const src = (f) => require('node:fs').readFileSync(require('node:path').join(__dirname, '../../..', f), 'utf8')
test('没开掷骰的主题：第一章的门、开机那一下、地图的长短都和以前一样', async (t) => {
  const w = await cover(t, { dice: false }), p = w.page; assert.equal(w.boots, 1, '开机那一下没了'); assert.equal(p.data.chapterGate.first, false, '门自己往下走了'); assert.equal(p.data.routeFly.card.quick, false, '地图变快了')
  const on = await cover(t); assert.equal(on.boots, 0, '开了掷骰的还有黑幕'); assert.equal(on.page.data.chapterGate.first, true)
})
test('第一章：章名和第一段一出来就在最后的位置，一格不动；后到的只淡入', async (t) => {
  const w = await cover(t), p = w.page; assert.equal(p.data.chapterGate.first, true); p.continueChapterGate()
  await w.until(() => w.enter.some((e) => e[0] === 'go'), '后面的淡入'); const on = w.enter.filter((e) => e[0])
  assert.ok(on.length >= 4); assert.deepEqual(on.filter((e) => e[1] !== 0 || e[2] !== true), [], '先挪到屏幕中间再升上去了')
  const css = src('pages/play/index.wxss'), at = css.indexOf('.chfull.ch-cin.ch-lead .ch-li'); assert.ok(at > css.lastIndexOf('.chfull.ch-cin--go .chh'), '要排在 ch-cin 那几条后面才压得住')
  assert.match(css.slice(at), /^[^}]*\.chh, [^}]*\.ch-cin__keep, [^}]*\.ch-cin__hide, [^}]*\.ch-route, [^}]*\{ transform: none; \}/)
  assert.equal(p.data.order, 'read')
})

/** 真的章节门：没有画布，封面章名量出来在 (118, 690)，故事页那一行在 (30, 141)。t = 组件里的毫秒 */
async function door2(t, props) {
  const { component } = require('./mount.js'), t0 = Date.now(), c = component(require('node:path').join(__dirname, '../../../pages/playkit/components/chapter-flip/index'), Object.assign({ mode: 'gate', first: true, info: { number: '01', title: '最后一夜', desc: '天亮以前送完。' }, look: { style: 'STARDUST', palette: 'DEFAULT' } }, props))
  const log = [], at = () => Date.now() - t0
  c.createSelectorQuery = () => { const q = { select: (s) => { q.s = s; return q }, fields: () => q, boundingClientRect: (f) => { q.f = f; return q }, exec: (f) => setImmediate(() => { if (q.f) q.f(/cf__ct/.test(q.s) ? { left: 118, top: 690, width: 108, height: 35.15 } : null); if (f) f([null]) }) }; return q }
  c.on.continue = () => log.push(['done', at()]); const go = c._continue; c._continue = () => { const left = c._left; go.call(c); if (!left && c._left) log.push(['leave', at()]) }
  let full = false; Object.defineProperty(c, '_full', { get: () => full, set: (v) => { full = v; log.push(['cover', at()]); if (props && props.near) c.setData({ to: TO }) } })
  const say = c.setData; c.setData = (p, cb) => { if (p.line || p['line.go']) log.push(['line', at(), p.line ? p.line.style : p['line.style']]); if (p.out) log.push(['out', at()]); if (p.capIn) log.push(['cap', at()]); say(p, cb) }
  t.after(() => c.gone()); c.up(); return { c, log, at, get: (k) => log.find((x) => x[0] === k), all: (k) => log.filter((x) => x[0] === k) }
}
const TO = { left: 30, top: 141, width: 330, height: 31.1 }, near = (a, b, why) => assert.ok(Math.abs(a - b) < 250, `${why}：${Math.round(a)}，该是 ${b}`)
test('封面上的章名走到故事页那一行：从封面的位置起步，只动 transform，走完 0.8 秒才换', async (t) => {
  const g = await door2(t, { near: true })
  await ms(1500); g.c.onTap(); await ms(1600); const [a, b] = g.all('line'); assert.ok(a && b, '没有走，两层淡出淡进')
  assert.match(a[2], /left:30px;top:141px;width:330px;.*translate\(88px,549px\) scale\(1\.13/); assert.match(b[2], /translate\(0px,0px\) scale\(1\)$/)
  assert.ok(g.get('done')[1] - b[1] >= 780, '没走到就换了'); assert.ok(g.get('out')[1] >= a[1] - 5, '章名还没换上去，封面先淡了')
  const css = src('pages/playkit/components/chapter-flip/index.wxss'); assert.match(css, /\.cf__ctl\.is-go \{ transition: transform calc\(\.8s\*var\(--ms,1\)\) var\(--cy-ease-standard, ease\); \}/); assert.match(css, /\.cf\.is-line \.cf__ct, [^{]*\{ visibility: hidden; \}/, '封面上那行没藏，会重影')
  const still = await door2(t, { reducedMotion: true }); await ms(1300); still.c.onTap(); await ms(200); assert.equal(still.all('line').length, 0); assert.ok(still.get('done'), '减弱动态直接到位')
})
test('第一章的封面自己往下走：字出齐停 1.6 秒；点一下提前；没盖满以前点了也等盖满；别的章不走', async (t) => {
  const [a, b, c, d] = await Promise.all([door2(t), door2(t), door2(t), door2(t, { first: false })]); await ms(300); c.c.onTap(); await ms(1500); b.c.onTap(); await ms(3600)
  near(a.get('leave')[1], a.get('cap')[1] + 1140 + 1600, '自己走的时刻'); near(b.get('leave')[1], 1800, '点一下提前')
  assert.ok(c.get('leave')[1] >= c.get('cover')[1], '封面没盖满就走了，底下是地图'); near(a.get('cover')[1], 1030, '盖满')
  assert.equal(d.log.some((x) => x[0] !== 'cap'), false, '后面的章要等玩家点')
  const js = src('pages/playkit/components/chapter-flip/index.js'); assert.match(js, /const FIRST_HOLD_MS = 1600;/); assert.match(js, /const AUTO_GO_MS = 4000;/, '圣诞颂歌的时长不许变')
  assert.match(src('pages/playkit/components/chapter-flip/index.wxml'), /class="cf__go" wx:if="\{\{cap\.end \? cap\.go : !first\}\}"/)
})
test('第一章的封面盖满以后才撤地图；撤封面和露出故事页的字是同一下', async (t) => {
  const w = await cover(t), p = w.page; assert.equal(p.data.routeFly.show, true, '封面还没盖满，地图先撤了')
  const real = p.selectComponent, flip = { _full: false }; p.selectComponent = (s) => (s === '#chapterFlip' ? flip : real(s)); await ms(900); assert.equal(p.data.routeFly.show, true, '封面还没盖满，地图先撤了')
  flip._full = true; await w.until(() => !p.data.routeFly.show, '撤地图'); assert.equal(p.data.chapterGate.show, true); await w.until(() => p.data.chapterGate.to, '量好章名落在哪')
  assert.equal(p.data.chEnter, 'hold'); assert.deepEqual(p.data.chapterGate.to, { left: 30, top: 140, width: 330, height: 31 })
  const both = []; const set = p.setData; p.setData = (a, cb) => { if (a['chapterGate.show'] === false && p.data.chapterGate.show) both.push(a.order); set(a, cb) }
  p.continueChapterGate(); assert.deepEqual(both, ['read'], '中间空一下'); assert.equal(p.data.chEnter, 'hold')
})
test('第一章前的路线地图：从出现到「进入第一章」能按共 4 秒，第一帧就看得见；章间的骑行不变', () => {
  const T = require('../../../pages/playkit/components/route-fly/timeline.js'), RF = require('../../../pages/play/utils/route-fly.js')
  for (const n of [3, 8, 30]) {
    const L = RF.layoutFromCoords(Array.from({ length: n }, (_, i) => [120 + i * 0.0021, 30 + Math.sin(i * 0.9) * 0.0016])), q = T.timeline(L, { W: 390, H: 844, quick: true }), old = T.timeline(L, { W: 390, H: 844 }), end = q.frameAt(q.cardAt)
    assert.equal(T.QUICK_MS, 4000); assert.ok(q.T_END <= 4000 && q.cardAt >= q.tweenEnd, n + ' 站放不完：' + q.T_END); assert.equal(q.T_BLACK, 0); assert.ok(q.frameAt(0).cam.s > 0)
    assert.ok(end.pin.every((p) => p.on), '有站没点亮'); assert.ok(old.T_END > 7000, '别处用的时间线变了')
  }
  const wxml = src('pages/playkit/components/route-fly/index.wxml'); assert.match(wxml, /<view wx:if="\{\{!\(card && card\.quick\)\}\}" class="op2__black/, '先黑一下'); assert.match(wxml, /<block wx:if="\{\{!\(card && card\.quick\)\}\}">\s*<view class="m3cloud /, '云比掷骰那屏亮，会亮一下')
  assert.match(src('pages/play/utils/play-fly.js'), /card: \{ quick: !!\(this\.data\.dice \|\| \{\}\)\.on, dice: [^,]+, city/); assert.equal((src('pages/play/utils/play-fly.js').match(/quick:/g) || []).length, 1, '章间的骑行也变快了')
})
test('地图真挂上：第一帧相机就在位，4 秒内能按', async (t) => {
  const { component } = require('./mount.js'), RF = require('../../../pages/play/utils/route-fly.js'), t0 = Date.now()
  const c = component(require('node:path').join(__dirname, '../../../pages/playkit/components/route-fly/index'), { layout: RF.layoutFromCoords(Array.from({ length: 6 }, (_, i) => [120 + i * 0.0021, 30 + (i % 2) * 0.001])), video: {}, card: { quick: true, chs: [], stats: [] } })
  t.after(() => c.gone()); let on = 0; const say = c.setData; c.setData = (p, cb) => { if (p.ready) assert.match(p.cam, /scale/, '第一帧没有相机'); if (p.cardOn && !on) on = Date.now() - t0; say(p, cb) }
  c.up(); await ms(3600); assert.ok(on && on + 900 <= 4100, '路线卡出来得太晚：' + on)
})
test('封面淡掉、字先出来的时候天气不断，只压暗；屏底那条先藏着', () => {
  const css = src('pages/play/index.wxss'), veil = /\.chfull\.ch-cin\.ch-lead \.ch-cin__veil \{ opacity: ([\d.]+); \}/.exec(css); assert.ok(veil && +veil[1] <= 0.7, '整块盖死了'); assert.ok(css.indexOf(veil[0]) > css.indexOf('.chfull.ch-cin--go .ch-cin__veil'))
  assert.match(css, /\.chfull\.ch-cin\.ch-lead \.nxd \{ opacity: 0; \}/); assert.match(src('pages/play/index.js'), /!\(this\.data\.dice\.on && this\.data\.order === 'gate'\)\) this\._playBoot\(\)/, '开机那块黑场盖住天气')
})
/* 分完点那一屏路线图：清单取不到也一定有。底用代码画的那套（pages/playkit/utils/fly-land.js），这里不画，只看有没有这一屏、照什么排、后到的清单换不换 */
const MAN = { path: [[0, 0], [900, 900]], stops: [[0, 0, 0], [900, 900, 1]], W: 1000, H: 1000, km: 2, z: 17, x0: 1, y0: 1, img: { dark: 'd.jpg', light: 'l.jpg' } }
const GET = { 404: (o) => setTimeout(() => o.success({ statusCode: 404, data: 'x' }), 20), 断网: (o) => setTimeout(() => o.fail({ errMsg: 'request:fail' }), 20), 清单坏了: (o) => setTimeout(() => o.success({ statusCode: 200, data: { path: 'x' } }), 20), 一直不回: () => {} }
/** o：get 清单怎么回，n 几站，ll 第几站有经纬度 */
async function bare(o) {
  const w = await door(), p = w.page, was = global.wx.request, asks = []
  global.wx.request = (q) => { if (/\/maps\//.test(q.url)) { asks.push(q); (o.get || (() => {}))(q) } else if (was) was(q) }
  p._playDisposed = false; p._flyFor = ''; p._flyTold = p._flyDrawn = false; p._flyLayout = null
  const nodes = Array.from({ length: o.n || 4 }, (_, i) => Object.assign({ nodeId: 9001 + i, name: '第' + (i + 1) + '站' }, (o.ll || (() => true))(i) ? { lng: 121 + i * 0.002, lat: 31 + (i % 2) * 0.001 } : {}))
  const real = p.data.nodes; p.data.nodes = nodes; p._flyPrep(); const back = () => { global.wx.request = was; p.data.nodes = real }
  return { w, p, asks, back }
}
for (const why of Object.keys(GET)) test('分完点：清单' + why + '，路线图照样出来，不等', async (t) => {
  const { w, p, asks, back } = await bare({ get: GET[why] }); t.after(() => { back(); w.close() })
  await roll(w); await points(w); await w.until(() => p.data.order === 'fly', '到路线图这一步'); assert.ok(p.data.routeFly.show, '到了这一步，画面没马上出来')
  assert.equal(p.data.routeFly.drawn, true); const L = p._flyLayout; assert.equal(L.stopPts.length, 4); assert.ok(L.x0 !== null, '有经纬度就照真的排')
  if (why === '一直不回') { asks[0].success({ statusCode: 200, data: MAN }); await ms(60); assert.equal(p._flyLayout, L, '清单后到，这一次不换'); assert.equal(p.data.routeFly.drawn, true) }
  back(); await map(w); await gate(w); check(t, w, ALL)
})
for (const [name, o] of [['都没有经纬度', { ll: () => false }], ['缺一站经纬度', { ll: (i) => i !== 2 }], ['只有 1 站', { n: 1 }], ['9 站', { n: 9, ll: () => false }]]) test('分完点：' + name + '，照先后排一条弯路，不写公里数', async (t) => {
  const { w, p, back } = await bare(Object.assign({ get: GET[404] }, o)); t.after(() => { back(); w.close() })
  await ms(60); const L = p._flyLayout, n = o.n || 4; assert.ok(L.drawn && L.x0 === null && !L.km); assert.equal(L.stopPts.length, n + 1); L.stopPts.forEach((q, i) => assert.ok(!i || q.k > L.stopPts[i - 1].k, '站的先后乱了'))
  p._topicMeta = {}; p.setData({ order: 'fly' }); assert.ok(p._orderFly()); assert.ok(p.data.routeFly.show); assert.ok(p.data.routeFly.card.stats.every((s) => s.v && s.k !== '公里')); assert.ok(p.data.routeFly.card.stats.some((s) => s.k === '站' && s.v === String(n)))
  const now = p._layoutNow(); assert.ok(!now || now.x0 !== null, '章间那一段不用弯路')
})
test('分完点：路线图上点两下只往下走一次；半路切后台回来还在；走了就不再动', async (t) => {
  const { w, p, back } = await bare({ get: GET[404] }); t.after(() => { back(); w.close() })
  await roll(w); await points(w); await w.until(() => p.data.routeFly.show, '路线图'); p.onHide(); await ms(120); assert.equal(p.data.order, 'fly'); assert.ok(p.data.routeFly.show)
  back(); p.onRouteFlyGo(); p.onRouteFlyGo(); await gate(w); check(t, w, ALL)
  const b = await bare({}); b.back(); b.p._flyFree(); b.p._playDisposed = true; await ms(2100); assert.ok(!b.p._flyLayout, '走了以后还在备'); b.w.close()
})
test('分完点：地图在分点那一屏就备在底下，没备好分点那一屏不走，备好了直接换上；一直没备好，3 秒也放', async (t) => {
  for (const late of [false, true]) {
    const { w, p, back } = await bare({ get: GET[404] }); t.after(() => { back(); w.close() }); const said = p.onRouteFlySet; let kept = 0; p.onRouteFlySet = () => { kept++ }   // 真组件说备好了，先扣住
    await roll(w); await w.until(() => p.data.routeFly.hold, '分点的时候没有先备'); assert.ok(!p.data.routeFly.show && p.data.order === 'dice'); const layout = p.data.routeFly.layout
    const go = points(w).catch(() => {}); await ms(700); assert.equal(p.data.order, 'dice', '没备好就走了'); assert.equal(p.data.dice.scene, 'points', '分点那一屏空了')
    p.onRouteFlySet = said; if (!late) p.onRouteFlySet(); else { clearTimeout(p._flyHoldT); p._flyHoldT = setTimeout(() => p.onRouteFlySet(), 200) }
    await go; await w.until(() => p.data.order === 'fly', '到路线图'); assert.ok(p.data.routeFly.show && !p.data.routeFly.hold); assert.equal(p.data.routeFly.layout, layout, '换上的不是备好的那一份'); back()
  }
})
test('没开掷骰、圣诞颂歌：清单取不到照旧，没有经纬度就跳过', () => {
  const RF = require('../../../pages/play/utils/route-fly.js'), api = require('../../../pages/play/utils/play-fly.js').methods(), was = global.wx
  global.wx = { request: (o) => o.success({ statusCode: 404 }) }
  try { for (const [data, ll] of [[{ dice: { on: false } }, false], [{ dice: { on: false } }, true], [{ dice: { on: true }, carol: true }, false]]) {
    const p = Object.assign({ data: Object.assign({ topicId: '9', nodes: [0, 1, 2].map((i) => (ll ? { lng: 121 + i * 0.002, lat: 31 } : {})), storyIntro: { brief: true } }, data), setData(o) { Object.assign(this.data, o) } }, api, { _briefBg() {}, _look: null }); p._flyPrep(); clearTimeout(p._flyLate)
    assert.equal(p._flyReady(), ll); if (!data.dice.on) { assert.ok(!p._flyDrawn); assert.deepEqual(p._flyLayout, ll ? RF.layoutFromCoords([[121, 31], [121.002, 31], [121.004, 31]]) : null) }
  } } finally { global.wx = was }
})
test('章首入场放过一次、第一章的门还开着：门没关就不算走完，关了才到正文', async (t) => {
  const w = await door(); t.after(() => w.close()); const p = w.page; await roll(w); await points(w); await map(w)
  await w.until(() => p.data.chapterGate.show && p.data.order === 'gate', '第一章的开场')
  Object.assign(p.data, { lookOn: true, reducedMotion: false }); p._fxFirst = () => false; assert.equal(p._scheduleChapterEntrance(false, false), true); assert.equal(p.data.order, 'gate')   // 上回停在门上退出，再进就是「放过了」
  await ms(1500); if (p.data.chapterGate.show) p.continueChapterGate(); await w.until(() => p.data.order === 'read', '正文')
})

// ---- 每一章都一样：第二章、退出再进、重进（真手机上只有从头走进来的第一章是对的）----
/** 换到第 n 章，停在它的封面上。o.dice false：没开掷骰 */
async function later(t, o = {}) {
  const w = await cover(t, o), p = w.page; p.continueChapterGate(); await w.until(() => !p.data.chapterGate.show && !p.data.chEnter && p.data.order === 'read', '第一章读着', 9000)
  const real = p.selectComponent; p.selectComponent = (s) => (s === '#chapterFlip' ? { _full: true } : real(s)); w.enter.length = 0
  p._endsShown = { 702: 1 }; p._legOrd = null; p.setData({ chapter: p._chapterFromCard(p.data.chapterCards[1]) }, () => p.openChapterFull()); await w.until(() => p.data.chapterGate.show, '第二章的封面'); return w
}
test('第二章：等玩家点，故事页先在封面底下铺好；撤封面和露字是同一下，不盖转场，章名一格不动', async (t) => {
  const w = await later(t), p = w.page; assert.equal(p.data.chapterGate.first, false); await w.until(() => p.data.chapterGate.to, '量好章名落在哪'); assert.equal(p.data.chapterGate.under, true); assert.equal(p.data.chapterGate.to.top, 140)
  let tx = 0; const real = p.selectComponent; p.selectComponent = (s) => (s === '#lookTx' ? { run: (f) => { tx++; f() } } : real(s)); p.continueChapterGate(); assert.equal(p.data.chapterGate.show, false); assert.equal(p.data.chEnter, 'hold')
  await w.until(() => w.enter.some((e) => e[0] === 'go'), '后面的淡入'); assert.equal(tx, 0, '中间又盖了一次转场'); assert.deepEqual(w.enter.filter((e) => e[0] && (e[1] !== 0 || e[2] !== true)), [])
})
test('没开掷骰的主题，第二章照旧：盖转场，先居中再升上去', async (t) => {
  const w = await later(t, { dice: false }), p = w.page; let tx = 0; const real = p.selectComponent; p.selectComponent = (s) => (s === '#lookTx' ? { run: (f) => { tx++; f() } } : real(s)); await ms(500); assert.ok(!p.data.chapterGate.under && !p.data.chapterGate.to)
  p.continueChapterGate(); await w.until(() => w.enter.some((e) => e[0] === 'go'), '入场'); assert.equal(tx, 1); assert.ok(w.enter.some((e) => e[0] === 'hold' && e[1] !== 0 && !e[2]))
})
test('停在第一章的封面就退出，再进：先后不提前走到正文，章名照样接过来', async (t) => {
  const go = async (w) => { w.page._look = { style: 'STARDUST', palette: 'DEFAULT' }; w.page.setData({ reducedMotion: false, lookOn: true }) }
  const a = await door(); await go(a); fly(a); await roll(a); await points(a); await map(a); await a.until(() => a.page.data.chapterGate.show && a.page._chEnterPending, '封面'); const store = a.kept(); a.close()
  const b = await door({ user: a.user, store }); t.after(() => b.close()); await go(b); fly(b); await map(b); await b.until(() => b.page.data.chapterGate.show, '封面'); await ms(300)
  assert.equal(b.page.data.order, 'gate', '封面还盖着，先后已经走到正文'); assert.equal(b.page._chEnterPending, true); b.page.loadData(); await ms(400); assert.equal(b.page.data.chapterGate.first, true, '重读一次，封面换成要点「开始阅读」的那种')
  b.page.continueChapterGate(); assert.equal(b.page.data.chEnter, 'hold'); assert.equal(b.page.data.chLead, true); assert.equal(b.page.data.routeFly.show, false, '地图还盖在正文上')
})
test('重进没有封面：等正文滚到位再露，不先居中；一直量不到也照样露', async (t) => {
  for (const mute of [false, true]) {
    const w = await later(t), p = w.page; p.setData({ chapterGate: { show: false }, order: 'gate', chEnter: '' }); p._chEnterPending = false; w.enter.length = 0
    let top = 700; const q0 = p.createSelectorQuery; p.createSelectorQuery = () => { const q = { select: () => q, boundingClientRect: (f) => { q.f = f; return q }, exec: () => { if (!mute) setTimeout(() => { top = Math.max(140, top - 200); q.f({ left: 30, top, width: 330, height: 31 }) }, 20) } }; return q }
    p._runChapterEntrance(); assert.equal(p.data.chWait, true); await w.until(() => p.data.order === 'read', '露出来'); if (!mute) assert.equal(top, 140, '还在滚就露了'); assert.equal(p.data.chWait, false); p.createSelectorQuery = q0
    await w.until(() => w.enter.some((e) => e[0] === 'go'), '后面的淡入'); assert.deepEqual(w.enter.filter((e) => e[0] && e[1] !== 0), [])
  }
})
test('后面的章的封面：不自己走，点了章名照样走过去；没等到位置就淡出，淡以前先让底下的章名露出来', async (t) => {
  const g = await door2(t, { first: false, lead: true, near: true }), n = await door2(t, { first: false, lead: true }); for (const x of [g, n]) x.c.on.bare = () => x.log.push(['bare', x.at()])
  await ms(5200); assert.ok(!g.get('leave') && !n.get('leave'), '自己走了'); g.c.onTap(); n.c.onTap(); await ms(2200)
  assert.equal(g.all('line').length, 2); assert.ok(!g.get('bare')); assert.ok(g.get('done')); assert.equal(n.all('line').length, 0); assert.ok(n.get('bare')[1] <= n.get('out')[1], '封面先淡了，底下还是空的'); assert.ok(n.get('done'))
  const css = src('pages/play/index.wxss'); assert.match(css, /\.chfull\.is-under \.chfull__stage, \.chfull\.is-under \.chfull__scroll \{ visibility: visible; \}/); assert.match(css, /\.ch-lead\.is-under:not\(\.is-bare\) \.chh, /)
})
