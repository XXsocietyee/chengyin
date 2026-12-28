'use strict'
// M7-y 真的故事页：章底停稳自己进下一章、名字走过去、还差一站就点结局。假服务器和真组件都用 story-page/kit.js。
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const { open, sleep, X } = require('../story-page/kit.js'), { component } = require('../story-page/mount.js')
const src = fs.readFileSync(path.join(X, 'pages/play/index.wxml'), 'utf8').split('\n')
const FROM = { x: 30, y: 400, w: 330, h: 30, fs: 24 }

const opening = async (w) => { if (!w.page.data.dice.on) await w.enter(); await w.until(() => w.scene === 'open', '开局'); await w.tap('run-duel'); await w.tap('run-open'); await w.tap('run-points'); await w.until(() => w.scene === 'story', '读故事') }
/** 真的 story-side，拿页面给它的数据；看不看得见由测试说 */
async function bottom(w) {
  const eyes = {}, c = component(path.join(X, 'pages/playrun/components/story-side/index'), { show: true, look: 'stardust', pal: 'default', reduced: !!w.page.data.reducedMotion, data: null })
  c.createIntersectionObserver = () => ({ relativeToViewport() { return this }, observe(sel, f) { eyes[sel] = f }, disconnect() {} })
  c.createSelectorQuery = () => { let f; const q = { select: () => q, fields: (o, g) => { f = g; return q }, exec: () => f({ left: FROM.x, top: FROM.y, width: FROM.w, height: FROM.h, fontSize: '24px' }) }; return q }
  c.on.act = (e) => { w.log.push('way ' + e.detail.type); w.page.onDiceAct(e) }
  const sync = () => c.setData({ data: w.page.data.dice.way })
  c.up(); sync(); await sleep(10)
  return { c, sync, see: (on) => eyes['.sd__end']({ intersectionRatio: on ? 1 : 0 }), went: () => w.log.filter((l) => l === 'way next').length }
}
/** 新标题在屏上的位置 */
const title = (w, top = 170) => { w.lands = []; const q = { select: (s) => { q.s = s; return q }, boundingClientRect: (f) => { q.f = f; return q }, fields: () => q, scrollOffset: () => q, selectAll: () => q, in: () => q, exec: (f) => { if (f && q.s === '.chfull__scroll') f([{ node: { scrollIntoView: (...a) => w.lands.push(a) } }]); if (q.s === '.chh .chh__t' && q.f) q.f({ left: 30, top, width: 330, height: 30 }) } }; w.page.createSelectorQuery = () => q }
/** 封面翻开了、出发页关了：kit 里没人点它们 */
const clear = (w) => w.page.setData({ 'chapterGate.show': false, 'storyIntro.show': false })
const chapter = (w) => String(w.page.data.chapter.id)
/** 走完第一章，停在章底 */
async function end1(t, o = {}) { const w = await open(Object.assign({ rolls: [15, 19, 18] }, o)); t.after(() => w.close()); await opening(w); w.page.setData({ reducedMotion: !!o.still }); title(w); await w.stop(); await w.stop(); clear(w); return w }

test('章底给的是「第二章 · 路线名」和下一章的名字，「轻点 · 下一章」那一行不出', async (t) => {
  const w = await end1(t), way = w.page.data.dice.way.way
  assert.equal(chapter(w), '701'); assert.equal(way.title, '第2章'); assert.equal(way.k, '第二章 · 最后一件失物'); assert.equal(way.hold, false)
  const row = src.find((l) => l.includes('轻点 · ')); assert.match(src[src.indexOf(row) - 1], /<block wx:if="\{\{!dice\.way\}\}">$/); assert.match(row, /<story-side show="\{\{true\}\}"[^>]*data="\{\{dice\.way\}\}"/)
})

test('章名的序号：章底和故事页同一个写法，没开掷骰的不动', () => {
  const wxs = /<wxs module="plim">([\s\S]*?)<\/wxs>/.exec(src.join('\n'))[1], m = {}; new Function('module', 'getRegExp', wxs)(m, (s) => new RegExp(s)); const { chapterNo } = require(path.join(X, 'pages/playrun/story/way.js'))
  for (const [a, b] of [['第 1 章', '第一章'], ['第 2 章', '第二章'], ['第 10 章', '第十章'], ['第 12 章', '第十二章'], ['第 20 章', '第二十章'], ['第 31 章', '第三十一章'], ['序章', '序章'], ['', '']]) { assert.equal(chapterNo(a), b); assert.equal(m.exports.no(a, true), b); assert.equal(m.exports.no(a, undefined), a) }
})

test('滑到底停稳 170 毫秒自己进；没停够不进；滑回去不进', async (t) => {
  const w = await end1(t), b = await bottom(w), real = global.setTimeout
  b.see(false); b.see(true); await sleep(8); assert.equal(b.went(), 0, '没停够 170 毫秒就走了')   // 时间快十倍：8 毫秒 = 80
  b.see(false); await sleep(60); assert.equal(b.went(), 0, '滑回去了还走'); assert.equal(chapter(w), '701')
  b.see(true); await w.until(() => b.went() === 1, '停稳了走'); await w.until(() => chapter(w) === '702', '进第二章'); assert.equal(global.setTimeout, real)
})

test('一打开就停在章底不算滑到底；连滑、连点只进一次', async (t) => {
  const w = await end1(t), b = await bottom(w)
  b.see(true); await sleep(60); assert.equal(b.went(), 0)
  b.see(false); b.see(true); await w.until(() => chapter(w) === '702', '进第二章'); b.see(false); b.see(true); b.c.go(); w.page.onDiceAct({ detail: { type: 'next', payload: { kind: 'next', from: FROM } } })
  await sleep(160); assert.equal(chapter(w), '702', '连滑多走了一章'); assert.equal(w.page.data.dice.way, null)
})

test('名字从原来的位置走到新标题：760 毫秒，中间不放散字、章节门、骑行', async (t) => {
  const w = await end1(t), lands = w.lands, seen = [], set = w.page.setData, gates = []
  w.page.setData = (p, cb) => { if (p['dice.fly'] !== undefined) seen.push([Date.now(), p['dice.fly']]); if (p.chapterGate && p.chapterGate.show || p.chDissolve || p.chRide || p.chEnter) gates.push(Object.keys(p)); set(p, cb) }
  w.page.onDiceAct({ detail: { type: 'next', payload: { kind: 'next', from: FROM } } })
  await w.until(() => seen.length === 3, '飞完'); assert.equal(chapter(w), '702'); assert.deepEqual(gates, [])
  assert.deepEqual(seen[0][1].fly.from, FROM); assert.equal(seen[0][1].fly.title, '第2章'); assert.equal(seen[0][1].fly.to, null)
  assert.deepEqual(seen[1][1].fly.to, { x: 30, y: 170 }); assert.equal(seen[2][1], null); assert.ok(seen[2][0] - seen[1][0] >= 760); assert.deepEqual(lands, [['#chapter-cur', { animated: false }]], '滚动没改成一步到位')
})

test('一步到位没滚到：退回原来的滚法，标题进了屏幕才起飞', async (t) => {
  const w = await end1(t), set = w.page.setData; let top = -900, to = null; title(w, -900)
  w.page.setData = (p, cb) => { if (p.chapterGameAnchor === 'chapter-cur') { top = 170; title(w, top) } if (p['dice.fly'] && p['dice.fly'].fly.to) to = p['dice.fly'].fly.to; set(p, cb) }
  w.page.onDiceAct({ detail: { type: 'next', payload: { kind: 'next', from: FROM } } }); await w.until(() => to, '起飞'); assert.deepEqual(to, { x: 30, y: 170 }); await w.until(() => !w.page.data.dice.fly, '收')
})

test('减弱动态：直接换，不飞', async (t) => {
  const w = await end1(t, { still: true }); w.page.onDiceAct({ detail: { type: 'next', payload: { kind: 'next', from: FROM } } }); assert.equal(w.page.data.dice.fly || null, null)
  await w.until(() => chapter(w) === '702' && !w.page._wayT, '换章'); assert.equal(w.page.data.dice.fly || null, null)
})

test('新标题一直量不到：一秒多就收，标题照样露出来', async (t) => {
  const w = await end1(t); w.page.createSelectorQuery = () => { const q = { select: () => q, selectAll: () => q, boundingClientRect: () => q, fields: () => q, scrollOffset: () => q, in: () => q, exec() {} }; return q }
  w.page.onDiceAct({ detail: { type: 'next', payload: { kind: 'next', from: FROM } } }); assert.ok(w.page.data.dice.fly); await w.until(() => !w.page.data.dice.fly && !w.page._wayT, '收', 9000); assert.equal(chapter(w), '702')
})

test('弹层开着不走，关了再滑能走', async (t) => {
  const w = await end1(t), go = () => w.page.onDiceAct({ detail: { type: 'next', payload: { kind: 'next', from: FROM } } })
  w.page.setData({ 'sheet.show': true }); go(); await sleep(30); assert.equal(chapter(w), '701'); w.page.setData({ 'sheet.show': false }); go(); await w.until(() => chapter(w) === '702', '走')
})

test('路上那颗还没掷：章底多停一会儿；掷了就放开', async (t) => {
  const w = await end1(t); w.page.onDiceAct({ detail: { type: 'next', payload: { kind: 'next', from: FROM } } }); await w.until(() => chapter(w) === '702' && !w.page._wayT, '第二章')
  await w.stop(); await w.stop(); clear(w); await w.until(() => w.page.data.dice.way, '第二章章底'); assert.equal(w.page.data.dice.mid.d.state, 'idle'); assert.equal(w.page.data.dice.way.way.hold, false); assert.equal(w.page.data.dice.way.way.slow, true)
  const b = await bottom(w); b.see(false); b.see(true); await sleep(100); assert.equal(b.went(), 0, '还没看见骰子就走了')
  w.page.onDiceAct({ detail: { type: 'open-roll', payload: { kind: 'mid', from: null } } }); await w.until(() => w.scene === 'duel', '掷骰'); await w.tap('run-duel'); await w.until(() => w.run.mid, '掷出'); if (!w.run.mid.final) await w.tap('run-duel', 1); await w.tap('run-duel'); await w.until(() => w.scene === 'story', '回故事')
  assert.ok(!w.page.data.dice.way.way.slow); b.sync(); await w.until(() => chapter(w) === '703', '放开以后走')
})

test('新标题一直量不到：飘着的章名最多一秒就收；玩家又滑了，马上收', async (t) => {
  for (const touch of [false, true]) {
    const w = await end1(t), deaf = { select: () => deaf, boundingClientRect: () => deaf, fields: () => deaf, scrollOffset: () => deaf, selectAll: () => deaf, in: () => deaf, exec: () => {} }; w.page.createSelectorQuery = () => deaf
    const from = Date.now(); w.page.onDiceAct({ detail: { type: 'next', payload: { kind: 'next', from: FROM } } }); await w.until(() => w.page.data.dice.fly, '起飞'); if (touch) { await sleep(5); w.page._storyTouchAt = Date.now() }
    const at = touch ? Date.now() : from; while (w.page.data.dice.fly && Date.now() - at < 9000) await sleep(5)
    assert.ok(Date.now() - at < (touch ? 700 : 1800), '还飘着 ' + (Date.now() - at))
  }
})

test('路上那颗一直不掷：停 3 秒自己进下一章，中间重画不重新数', async (t) => {
  const w = await end1(t); w.page.onDiceAct({ detail: { type: 'next', payload: { kind: 'next', from: FROM } } }); await w.until(() => chapter(w) === '702' && !w.page._wayT, '第二章')
  await w.stop(); await w.stop(); clear(w); await w.until(() => w.page.data.dice.way, '第二章章底'); assert.equal(w.page.data.dice.mid.d.state, 'idle')
  const b = await bottom(w), from = Date.now(); b.see(false); b.see(true); const redraw = setInterval(b.sync, 20)
  while (chapter(w) !== '703' && Date.now() - from < 6000) await sleep(20)
  clearInterval(redraw); const ms = Date.now() - from; assert.equal(chapter(w), '703', '停在章名走不了'); assert.ok(ms >= 2900 && ms < 4500, '停了 ' + ms); assert.equal(w.run.canRoll, 'mid', '没掷的那颗丢了')
})

test('停着的时候点了那颗：先掷，不抢着换章；掷完接着走', async (t) => {
  const w = await end1(t); w.page.onDiceAct({ detail: { type: 'next', payload: { kind: 'next', from: FROM } } }); await w.until(() => chapter(w) === '702' && !w.page._wayT, '第二章')
  await w.stop(); await w.stop(); clear(w); await w.until(() => w.page.data.dice.way, '第二章章底'); const b = await bottom(w); b.see(false); b.see(true); await sleep(30)
  w.page.onDiceAct({ detail: { type: 'open-roll', payload: { kind: 'mid', from: null } } }); await w.until(() => w.scene === 'duel', '掷骰'); await sleep(400); assert.equal(chapter(w), '702', '掷到一半换章了')
  await w.tap('run-duel'); await w.until(() => w.run.mid, '掷出'); if (!w.run.mid.final) await w.tap('run-duel', 1); await w.tap('run-duel'); await w.until(() => w.scene === 'story', '回故事')
  b.sync(); await w.until(() => chapter(w) === '703', '掷完接着走')
})

test('后面没有正文的章也停在章底，等玩家自己滑', async (t) => {
  const w = await end1(t, { bare: true }); await sleep(60); assert.equal(chapter(w), '701'); assert.equal(w.page.data.dice.way.way.title, '第2章')
  w.page.onDiceAct({ detail: { type: 'next', payload: { kind: 'next', from: FROM } } }); await w.until(() => chapter(w) === '702', '走')
})

test('最后一章没有下一章', async (t) => {
  const w = await open({ rolls: [15, 19, 18] }); t.after(() => w.close()); await opening(w); for (let i = 0; i < 8; i += 1) await w.stop()
  assert.equal(chapter(w), '704'); assert.equal(w.page.data.allDone, true); assert.equal(w.page.data.dice.way, null)
})

test('最后一章讲到底、还有一站没走到就点结局：说哪一站，不进掷骰，还能再点', async (t) => {
  const side = (d) => { const z = d.chapters[3]; z.blocks = z.blocks.filter((b) => b.nodeId !== 9008 && b.key !== 't8') }   // 第八站不在正文里
  const w = await open({ rolls: [15, 19, 18], body: side }); t.after(() => w.close()); const said = []; global.wx.showToast = (o) => said.push(o.title); await opening(w); for (let i = 0; i < 7; i += 1) { await w.stop(); if (w.run.zero.length) { w.page.onDiceAct({ detail: { type: 'heal-open' } }); await w.until(() => w.scene === 'ball', '恢复球'); await w.tap('run-ball'); await w.until(() => w.scene === 'story', '恢复') } }
  assert.equal(chapter(w), '704'); assert.equal(w.page.data.allDone, false); assert.equal(w.page.data.dice.end.early, '第8站'); assert.equal(w.page.data.dice.end.state, 'idle')
  const toast = w.page._wayTell; let told = ''; w.page._wayTell = (n) => { told = n; toast.call(w.page, n) }
  for (let k = 0; k < 2; k += 1) { told = ''; w.page.onDiceAct({ detail: { type: 'open-roll', payload: { kind: 'end', from: null } } }); assert.equal(told, '第8站'); assert.equal(w.page.data.dice.end.state, 'opening'); await w.until(() => w.page.data.dice.end.state === 'idle', '放开') }
  assert.equal(w.scene, 'story'); assert.match(fs.readFileSync(path.join(X, 'pages/playrun/story/way.js'), 'utf8'), /'还有一站没到：' \+ name/)
})

test('没开掷骰：章底一字不变，照旧走原来的换章', async (t) => {
  const w = await open({ topic: 9, dice: false }); t.after(() => w.close()); await w.enter(); await w.stop(); await w.stop()
  const d = w.page.data; assert.equal(d.dice.on, false); assert.deepEqual(Object.keys(d.dice).filter((k) => !['on', 'look', 'pal', 'leads', 'cards', 'seat', 'maps', 'mini'].includes(k)), []); assert.equal(w.page._way, undefined); assert.equal(chapter(w), '701')
  const row = src.find((l) => l.includes('轻点 · ')), cond = /<view wx:if="\{\{([^}]*)\}\}" class="nxd"/.exec(row)[1]
  const val = (e) => new Function('d', 'plim', 'with(d){return (' + e + ')}')(Object.assign({}, d), { end: () => true })
  assert.equal(val(cond), true); assert.equal(val("'轻点 · ' + (nextNode.name ? '去下一站 ' + nextNode.name : '下一章')"), '轻点 · 去下一站 第3站')
  assert.ok(!val('dice.way') && !val('dice.fly') && !val('dice.end'))
  let ran = 0; const old = w.page._withLookTransition; w.page._withLookTransition = (f) => { ran += 1; old ? old.call(w.page, f) : f() }; w.page.onStoryDone(); await w.until(() => chapter(w) === '702', '换章', 9000); assert.equal(ran, 1)
})
