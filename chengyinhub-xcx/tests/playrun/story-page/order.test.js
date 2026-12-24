'use strict'
// 守住先后：出发页 → 飞越 → 开局骰子、分点 → 第一章的开场 → 正文。故事页在开场放完以前一帧都不露。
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
async function fly(w) { w.page.startStoryIntro(); if (w.page.data.routeFly.show) { await ms(2000); w.page.onRouteFlyGo() } }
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
}
const ALL = ['brief', 'fly', 'dice', 'gate', 'story']

const NETS = [
  ['快', () => ({})],
  ['慢 3 秒', () => ({ slow: 3000 })],
]
for (const [name, net] of NETS) {
  test(`网${name}，新开一局`, async (t) => {
    const w = await door(net()); t.after(() => w.close()); await fly(w); await roll(w); await points(w); await gate(w); check(t, w, ALL)
  })
  test(`网${name}，掷完没分点就退出，再进接着分点`, async (t) => {
    const a = await door(net()); await fly(a); await roll(a); await a.until(() => a.scene === 'points', '分点'); check(t, a, ['brief', 'fly', 'dice']); const store = a.kept(); a.close()
    const b = await door(Object.assign(net(), { user: a.user, store })); t.after(() => b.close()); await fly(b); await b.until(() => b.scene === 'points', '接着分点', 9000); await points(b); await gate(b)
    check(t, b, ['brief', 'dice', 'gate', 'story']); assert.ok(!b.log.some((l) => /^POST .*\/start$/.test(l)), '又掷了一次')
  })
  test(`网${name}，第一章开场一半就退出，再进从开场接着`, async (t) => {
    const a = await door(net()); await fly(a); await roll(a); await points(a); await a.until(() => a.page.data.chapterGate.show, '开场'); check(t, a, ['brief', 'fly', 'dice', 'gate']); const store = a.kept(); a.close()
    const b = await door(Object.assign(net(), { user: a.user, store })); t.after(() => b.close()); await fly(b); await gate(b); check(t, b, ['brief', 'gate', 'story'])
    const again = b.kept(); b.close(); const c = await door(Object.assign(net(), { user: a.user, store: again })); t.after(() => c.close()); await fly(c); await c.until(() => c.page.data.order === 'read', '正文'); check(t, c, ['brief', 'story'])
  })
}

/** 断网：按钮版排在正文前面 */
async function press(w, t) { const d = () => w.page.data.dice; await w.until(() => d().plain && d().plain[0] && !d().wait && d().plain[0].btns[0].t === t, '按钮「' + t + '」', 20000); w.page.onPlainTap({ currentTarget: { dataset: { b: 0, i: 0 } } }) }
test('断网，新开一局：按钮版的骰子接上，也在正文前面', async (t) => {
  let off = true; const w = await door({ net: () => off }); t.after(() => w.close()); await fly(w)
  await w.until(() => w.page.data.dice.plain, '按钮版', 20000); assert.equal(w.page.data.chapterParas.length, 0); off = false
  await press(w, '再试一次'); await press(w, '掷'); await press(w, '就这样分'); await gate(w); check(t, w, ALL)
})
test('断网，掷完退出再进；开场一半退出再进', async (t) => {
  let off = false; const a = await door({ net: () => off }); await fly(a); await roll(a); let store = a.kept(); a.close()
  off = true; const b = await door({ net: () => off, user: a.user, store }); await fly(b); await b.until(() => b.page.data.dice.plain, '按钮版', 20000); off = false
  await press(b, '再试一次'); await press(b, '就这样分'); await b.until(() => b.page.data.chapterGate.show, '开场'); check(t, b, ['brief', 'dice', 'gate']); store = b.kept(); b.close()
  off = true; const c = await door({ net: () => off, user: a.user, store }); t.after(() => c.close()); await fly(c); await c.until(() => c.page.data.dice.plain, '按钮版', 20000); off = false; await press(c, '再试一次'); await gate(c); check(t, c, ['brief', 'dice', 'gate', 'story'])
})
test('分包没下来：按钮版也在正文前面', async (t) => {
  const pack = Promise.reject(new Error('没下来')); pack.catch(() => {}); const w = await door({ pack }); t.after(() => w.close()); await fly(w); await press(w, '掷'); await press(w, '就这样分'); await gate(w); check(t, w, ALL)
})

test('没开掷骰的主题：飞越 → 第一章的开场 → 正文，也不先露；再进不重放', async (t) => {
  const o = { dice: false, topic: 9 }, a = await door(o); await fly(a); await gate(a); check(t, a, ['brief', 'fly', 'gate', 'story']); const store = a.kept(); a.close()
  const b = await door(Object.assign({ user: a.user, store }, o)); t.after(() => b.close()); await b.until(() => b.page.data.order === 'read', '正文'); check(t, b, ['story'])
  await sleep(20); const n = b.rows.length; b.page.loadData(); await sleep(100); assert.ok(b.rows.slice(n).every((r) => r.layer === 'story'), '读着的时候重读一次，故事页闪了：' + line(b.rows))
})

test('只有一处管先后：别处不许自己打开故事页', () => {
  const fs = require('node:fs'), path = require('node:path'), dir = path.join(__dirname, '../../../pages/play'), read = (f) => fs.readFileSync(path.join(dir, f), 'utf8')
  assert.match(read('index.js'), /openChapterFull\(\) \{\n {4}if \(this\._orderWait\(\)\) return;/)
  for (const f of ['utils/dice-run.js', 'utils/dice-plain.js', 'utils/dice-cover.js']) assert.ok(!/openChapterFull|showChapterGate/.test(read(f)), f + ' 自己打开了故事页')
  assert.match(read('index.wxml'), /class="chfull \{\{pfCls\}\} \{\{order && order !== 'read' \? 'is-wait' : ''\}\}/); assert.match(read('index.wxss'), /\.chfull\.is-wait \.chfull__stage/)
})
