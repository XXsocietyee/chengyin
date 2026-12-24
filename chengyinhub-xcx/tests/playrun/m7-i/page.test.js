'use strict'
// 真的 pages/play 页面 + 合同里的假服务器（story-page/kit.js）。样例只用《最后一件失物》。
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const { open, sleep, fetched, X } = require('../story-page/kit.js')
const { parse } = require('../story/lib/wxml.js')
const RT = require('../m7-a/runtime.js')
const LOOK = { style: 'PAPER', palette: 'DEFAULT' }, COVER = 'https://example.invalid/counter.jpg'
const wxml = fs.readFileSync(path.join(X, 'pages/play/index.wxml'), 'utf8')
const states = (w) => w.log.filter((l) => l === 'GET /api/play/check/run/state').length
const runs = (w) => w.log.filter((l) => l.includes('/check/run/'))

/** 打开一页，给 /nodes 补上外观和章首图；o.state 可以换掉 GET state 的回应 */
async function enter(o) {
  const w = await open(Object.assign({ look: LOOK }, o)), send = w.app.sendRequest
  w.app.sendRequest = (r) => {
    const ok = r.success
    if (r.url === '/api/play/nodes') r = Object.assign({}, r, { success: (b) => { b.data.chapters.forEach((c) => { c.cover = COVER; c.description = '失物招领处的柜台' }); ok(b) } })
    if (o.state && r.url === '/api/play/check/run/state') { const x = o.state(); if (x === 'fail') { w.log.push('GET ' + r.url); setImmediate(() => r.fail({ errMsg: 'request:fail' })); return } }
    send(r)
  }
  w.page.landed = []
  w.page._landAt = (a) => w.page.landed.push(a)
  w.page.loadData(true); await sleep(60)
  return w
}
async function tapStart(w, back) { if (back) { await w.until(() => backShown(w), '接着上次'); w.page.onDiceBack() } else w.page.startStoryIntro(); await w.until(() => !w.page.data.storyIntro.show, '出发页收起'); await sleep(20) }
async function opening(w) {
  await w.tap('run-duel'); await w.until(() => w.run.start, '开局掷出'); if (!w.run.start.final) await w.tap('run-duel', 1)
  await w.tap('run-duel'); await w.tap('run-open'); await w.tap('run-points'); await w.until(() => w.run.stat, '分好点'); await w.tap('run-points'); await w.until(() => w.scene === 'story', '进故事'); await sleep(60)
}
const coverOf = (w) => w.page.data.chapterParas.find((p) => p.kind === 'cover')
/** 同一台手机再进来：本机存的东西还在 */
async function again(a, o) { const keep = {}; global.wx.getStorageInfoSync().keys.forEach((k) => { keep[k] = global.wx.getStorageSync(k) }); a.close(); const w = await openWith(keep, Object.assign({ user: a.user, done: a.done }, o)); return w }
async function openWith(keep, o) {
  const H = require(path.join(X, 'tests/helpers/route-playthrough-page.js')), was = H.installGlobals
  H.installGlobals = () => { was(); Object.keys(keep).forEach((k) => global.wx.setStorageSync(k, keep[k])) }
  try { return await enter(o) } finally { H.installGlobals = was }
}

// ---- 只为看节点：按真 WXML 求 wx:if / wx:elif / wx:else ----
const nodesOf = (tag, tree, up = [], out = []) => { tree.forEach((n, i) => { if (!n.tag) return; const at = up.concat([{ n, tree, i }]); if (n.tag === tag) out.push(at); nodesOf(tag, n.kids, at, out) }); return out }
const plim = (() => { const m = { exports: {} }; new Function('module', /<wxs module="plim">([\s\S]*?)<\/wxs>/.exec(wxml)[1])(m); return m.exports })()
const ev = (s, d) => new Function('d', 'plim', 'with(d){return (' + /^\{\{([\s\S]*)\}\}$/.exec(s)[1] + ')}')(d, plim)
function shown(chain, d) {
  return chain.every(({ n, tree, i }) => {
    if (n.attrs['wx:if'] && !ev(n.attrs['wx:if'], d)) return false
    if (!('wx:elif' in n.attrs) && !('wx:else' in n.attrs)) return true
    if (n.attrs['wx:elif'] && !ev(n.attrs['wx:elif'], d)) return false
    for (let k = i - 1; k >= 0; k -= 1) { const p = tree[k]; if (!p.tag) continue; const c = p.attrs['wx:if'] || p.attrs['wx:elif']; if (c && ev(c, d)) return false; if (p.attrs['wx:if']) return true }
    return true
  })
}
const TREE = parse(wxml), PIC = nodesOf('story-pic', TREE), GHOST = nodesOf('view', TREE).filter((c) => c[c.length - 1].n.attrs.bindtap === 'onDiceBack')
const picShown = (w) => w.page.data.chapterParas.filter((item, index) => shown(PIC[0].slice(-2), Object.assign({}, w.page.data, { item, index }))).length
const oldCover = (w) => { const im = nodesOf('image', TREE).filter((c) => /chfull__cover/.test(c[c.length - 1].n.attrs.class) && c[c.length - 2].n.attrs['wx:elif'] === "{{item.kind === 'cover'}}"); assert.equal(im.length, 1); return w.page.data.chapterParas.filter((item) => shown(im[0].slice(-2), Object.assign({}, w.page.data, { item }))).length }
const backShown = (w) => shown(GHOST[0], w.page.data)

test('章首图换成 story-pic：图、图说、没看过；看过一次以后重铺和重进都不再盖', async (t) => {
  const a = await enter({ rolls: [15] }); await tapStart(a); await opening(a)
  assert.equal(PIC.length, 1); assert.equal(picShown(a), 1); assert.equal(oldCover(a), 0)
  const c = coverOf(a), i = a.page.data.chapterParas.indexOf(c)
  assert.deepEqual(c.pic, { id: '701-cover', src: COVER, alt: '失物招领处的柜台', seen: false, h: 0 })
  a.page.onStoryPic({ currentTarget: { dataset: { i } }, detail: { type: 'pic-seen', payload: { id: '701-cover' } } })
  await a.stop(); assert.equal(coverOf(a).pic.seen, true)
  const b = await again(a); t.after(() => b.close()); await tapStart(b, true); await b.until(() => b.page.data.chapterParas.length, '正文'); assert.equal(coverOf(b).pic.seen, true)
})

test('图加载失败：换回原来那张图，正文一段不少，重铺也不再换回去', async (t) => {
  const w = await enter({ rolls: [15] }); t.after(() => w.close()); await tapStart(w); await opening(w)
  const text = w.page.data.chapterParas.map((p) => p.text), i = w.page.data.chapterParas.indexOf(coverOf(w))
  w.page.onStoryPic({ currentTarget: { dataset: { i } }, detail: { type: 'pic-fail', payload: { id: '别的图' } } }); assert.equal(picShown(w), 1)
  w.page.onStoryPic({ currentTarget: { dataset: { i } }, detail: { type: 'pic-fail', payload: { id: '701-cover' } } })
  assert.equal(picShown(w), 0); assert.equal(oldCover(w), 1); assert.deepEqual(w.page.data.chapterParas.map((p) => p.text), text)
  w.page.openChapterFull(); await sleep(30); assert.equal(picShown(w), 0); assert.equal(oldCover(w), 1)
})

test('把滚动交给组件：WebView 不给 top；Skyline 没有背景层时自己补一套共享变量', async (t) => {
  const w = await enter({ rolls: [15] }); t.after(() => w.close()); await tapStart(w); await opening(w)
  const got = [], sel = w.page.selectComponent; w.page.selectComponent = (s) => (s === '#sp-cover' ? { link: (o) => got.push(o) } : sel(s))
  w.page._diceLaid(); assert.equal(got[0].host, w.page); assert.equal(got[0].scroll, '.chfull__scroll'); assert.equal(got[0].top, undefined)
  global.wx.worklet = RT.worklet(); w.page._sky = true; w.page._diceLaid(); w.page._sky = false; delete global.wx.worklet
  assert.equal(got[1].top, w.page._skyTop); assert.ok(w.page._skyGx && w.page._skyGy && w.page._skyBound)
})

test('分包来得慢：等它，正文不先露；掷完分完再读，章首图照样盖着', async (t) => {
  let give; const pack = new Promise((r) => { give = r }), w = await enter({ rolls: [15], pack }); t.after(() => w.close()); w.page.startStoryIntro(); await sleep(400)
  assert.equal(w.page.data.chapterParas.length, 0); assert.equal(w.page.data.dice.plain, undefined); assert.equal(w.page.data.storyIntro.show, true, '还没有别的可看，出发页先别撤')
  give(); await w.until(() => w.scene === 'open', '骰子到了'); await opening(w); await w.until(() => w.page.data.order === 'read', '正文'); assert.equal(picShown(w), 1); assert.equal(oldCover(w), 0)
})

test('走完的人重进、分包没下来：通关页打开，出发页不垫在底下', async (t) => {
  const pack = Promise.reject(new Error('没下来')); pack.catch(() => {}); const w = await enter({ done: new Set([1, 2, 3, 4, 5, 6, 7, 8]), pack }); t.after(() => w.close())
  await w.until(() => !w.page.data.dice.on, '骰子收起'); await sleep(40); assert.ok(w.page.finishes); assert.equal(w.page.data.storyIntro.show, false)
})

test('第一次进来：出发页没有「接着上次」', async (t) => {
  const w = await enter({ rolls: [15] }); t.after(() => w.close()); assert.equal(w.page.data.storyIntro.show, true); assert.equal(backShown(w), false); assert.equal(GHOST.length, 1)
  w.page.onDiceBack(); assert.equal(w.page.data.storyIntro.out, false, '没有这一行时按不动')
})

test('同一台手机再进来：多一个「接着上次」，点了不飞路线，从这一章的章首读起，点数从服务器来', async (t) => {
  const a = await enter({ rolls: [15] }); await tapStart(a); await opening(a); await a.stop()
  const line = a.page.data.chapterParas.filter((p) => p.kind === 'text').pop(); a.page._saveReadingPos(line); await sleep(2100)
  const stat = a.run.stat, start = a.run.start
  const b = await again(a); t.after(() => b.close()); assert.equal(b.page.data.storyIntro.show, true, '出发页没出'); await b.until(() => backShown(b), '接着上次')
  assert.equal(b.stage.c, null, '出发页底下就开局了'); assert.equal(states(b), 1)
  b.page.loadData(false); await sleep(60); assert.equal(b.page.data.storyIntro.show, true); assert.equal(b.stage.c, null, '重读一次就在底下开局')
  let flew = 0; b.page._flyStart = () => { flew += 1; return false }
  await tapStart(b, true); await b.until(() => b.scene === 'story' && b.page.data.chapterParas.length, '进故事'); await sleep(60); assert.equal(flew, 0)
  assert.deepEqual(b.page.landed, [], '网页从章首开始（echo.js resume），不落到上次那一段'); assert.deepEqual(b.run.stat, stat); assert.deepEqual(b.run.start, start); assert.equal(b.scene, 'story')
  assert.ok(!b.log.some((l) => /^POST .*\/(start|points|roll)$/.test(l)), '又掷了一次')
  b.page.loadData(false); await sleep(100); assert.equal(b.page.data.storyIntro.show, false, '同一次进来又出了一遍出发页')
})

test('换了手机：本机没有记录，也从这一章的章首读起', async (t) => {
  const a = await enter({ rolls: [15] }); await tapStart(a); await opening(a); await a.stop(); a.close()
  const b = await enter({ user: a.user, done: a.done }); t.after(() => b.close()); await b.until(() => backShown(b), '接着上次')
  await tapStart(b, true); await b.until(() => b.scene === 'story' && b.page.data.chapterParas.length, '进故事'); await sleep(60); assert.deepEqual(b.page.landed, [])
})

test('掷了一半走开：点「接着上次」接着问要不要重掷', async (t) => {
  const a = await enter({ rolls: [15, 6, 2] }); await tapStart(a); await opening(a)
  let g = 0; while (a.run.canRoll !== 'mid') { assert.ok(g++ < 12); if (a.scene === 'ball') { await a.tap('run-ball'); await a.until(() => !a.run.zero.length, '撞满'); await a.until(() => a.scene === 'story', '回故事') } else await a.stop() } await sleep(150)
  a.page.onDiceAct({ detail: { type: 'open-roll', payload: { kind: 'mid' } } }); await a.tap('run-duel'); await a.until(() => a.run.phase === 'ASK', '问重掷')
  const b = await again(a); t.after(() => b.close()); await b.until(() => backShown(b), '接着上次'); await tapStart(b, true); await b.until(() => b.scene === 'duel', '接着问'); assert.equal(b.run.phase, 'ASK')
})

test('读不到这一局：不出「接着上次」，「出发」照样能进', async (t) => {
  const a = await enter({ rolls: [15] }); await tapStart(a); await opening(a)
  let bad = true; const b = await again(a, { state: () => (bad ? 'fail' : '') }); t.after(() => b.close()); await sleep(80); assert.equal(b.page.data.storyIntro.show, true); assert.equal(backShown(b), false)
  bad = false; await tapStart(b); await b.until(() => b.scene === 'story', '进故事'); assert.ok(b.page.data.chapterParas.length)
})

test('没开掷骰的主题：不多节点、不发请求、不取分包，正文逐字不变，第二次进来仍不出出发页', async (t) => {
  const n = fetched.length, a = await enter({ topic: 9, dice: false }); await tapStart(a); await a.until(() => a.page.data.chapterParas.length, '正文')
  assert.equal(fetched.length, n); assert.deepEqual(runs(a), []); assert.deepEqual(a.page.data.dice, { on: false })
  assert.equal(picShown(a), 0); assert.equal(oldCover(a), 1); assert.equal(backShown(a), false); assert.ok(a.page.data.chapterParas.every((p) => !('pic' in p)))
  // 正文和同一主题开了掷骰时逐字一样；封面那一段除了多带的 pic 也一样
  const d = await enter({ topic: 1, rolls: [15] }); await tapStart(d); await opening(d)
  const strip = (l) => l.map((p) => [p.kind, p.text, p.url]); assert.deepEqual(strip(a.page.data.chapterParas), strip(d.page.data.chapterParas)); d.close()
  const text = strip(a.page.data.chapterParas); await a.page.openChapterFull(); assert.deepEqual(strip(a.page.data.chapterParas), text)
  a.close(); assert.deepEqual([...new Set(fetched.slice(n))].sort(), ['../../playrun/core/fonts.js', '../../playrun/entry.js'], '开了掷骰的只取这两份：出发页先下手写字和纸本的字，再取骰子')
  assert.equal(fetched[n], '../../playrun/core/fonts.js'); assert.equal(fetched.slice(n).filter((x) => x.endsWith('/entry.js')).length, 1)
})

test('没开掷骰的主题重进：和现在一样直接进故事', async (t) => {
  const a = await enter({ topic: 9, dice: false }); await tapStart(a); const n = fetched.length
  const b = await again(a, { topic: 9, dice: false }); t.after(() => b.close()); assert.equal(b.page.data.storyIntro.show, false); assert.ok(b.page.data.chapterParas.length); assert.equal(fetched.length, n); assert.deepEqual(runs(b), [])
})

test('别的行不动：新节点都写在原行里，index.wxml 行数不变', () => {
  const l = wxml.split('\n'); assert.equal(l.findIndex((x) => x.includes('<story-pic')), 247); assert.equal(l.findIndex((x) => x.includes('bindtap="onDiceBack"')), 402); assert.equal(l.length, 1943); assert.match(l[1940], /id="diceStage"/)
})
