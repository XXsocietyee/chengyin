'use strict'
// 没开掷骰的城市路线、自由探索、以前走完的场次：真的 pages/play 页面走到完成，出护照。圣诞颂歌不出。
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs')
const { open, sleep, fetched, X } = require('../playrun/story-page/kit.js')
const any = require('../../subpackagePass/run-passport/lib/any.js'), { TABLE, passLook } = require('../../subpackagePass/run-passport/lib/any-look.js'), look = require('../../pages/play/utils/theme-look.js')
const M = require('../../subpackagePass/run-passport/lib/model.js')

const T0 = Date.UTC(2026, 11, 23, 5, 10)
/** 样例路线：最后一件失物，站名是编的 */
const body = (more) => (d) => { d.nodes.forEach((n, i) => { n.latitude = 31.2 + i / 500; n.longitude = 121.4 + i / 700; n.doneAt = n.done ? T0 + i * 6e5 : null; n.answer = '不许露的答案' }); if (more) more(d) }
const REPORT = { completionKind: 'LEGITIMATE_COMPLETION', startedAt: '2026-12-23 13:10:00', completedAt: '2026-12-23 15:40:00', nodes: [], rewards: { nodes: [{ nodeId: 9001, status: 'claimed', reward: '到店券:一杯热茶 · 勋章:样例章 · 探索值 10' }, { nodeId: 9002, status: 'pending', claimableAt: 1, reward: '老板留的一张明信片' }, { nodeId: 9003, status: 'none', reward: null }] } }
const serve = (r) => { if (r.url !== '/api/play/player-journey/report') return false; r.success({ code: 200, data: REPORT }); return true }
const all = () => new Set([1, 2, 3, 4, 5, 6, 7, 8])
/** 末章收尾读过了；结局卡开着就点「继续」。原来的完成面板要过这两步 */
async function panel(w) { w.page._chapterTrailRead = READ; await w.until(() => { if ((w.page.data.previewEnding || {}).show) w.page.continueLifeEnding(); return w.page.data.showFinish }, '完成面板') }
const READ = { 701: true, 702: true, 703: true, 704: true }
const passport = (w) => (w.page.data.pass || {}).on
async function start(t, o = {}) { const n = fetched.length, w = await open({ topic: 9, dice: false, serve, body: body(), ...o }); t.after(() => { if (w.page._passClose) w.page._passClose(); w.close() }); w.fetched = () => fetched.slice(n); w.page.goBackDetail = () => { w.left = true }; return w }

test('走完的城市路线从票夹再进来：直接是翻开盖好章的护照，完成面板不出，不下掷骰分包', async (t) => {
  const w = await start(t, { done: all() }); await w.enter(); await w.until(() => passport(w), '护照')
  const { data } = w.page.data.pass, trip = data.trips[0]
  assert.equal(w.page.data.showFinish, false); assert.equal(data.seen, true); assert.deepEqual(data.actions.map((a) => a.text), ['分享', '回到路线'])
  assert.deepEqual([trip.route, trip.stops.length, trip.done, trip.total, trip.date], ['最后一件失物', 8, 8, 8, '2026.12.23']); assert.ok(Number(trip.km) > 0)
  assert.deepEqual([trip.dice, trip.serial], [[], '']); ['hp', 'stamina', 'luck'].forEach((k) => assert.ok(!(k in trip), k))
  assert.ok(!JSON.stringify(trip).includes('不许露的答案')); assert.ok(!w.fetched().some((f) => f.includes('playrun')), '多下了掷骰分包：' + w.fetched())
  assert.deepEqual([trip.sum.minutes, trip.sum.done, trip.sum.total], [150, 8, 8]); ['hp', 'stamina', 'luck', 'score', 'best', 'steps'].forEach((k) => assert.ok(!(k in trip.sum), k))
  assert.deepEqual(trip.got.rewards, [{ name: '一杯热茶', kind: 'coupon', taken: true }, { name: '老板留的一张明信片', kind: 'item', taken: false }]); assert.ok(!trip.open)
})

test('刚走完：从飞进来开始演，票上的字给到；合上回票夹，不露故事页', async (t) => {
  const w = await start(t); await w.enter(); for (let i = 0; i < 8; i += 1) { if (w.page._chapterTrailNext) { w.page.onStoryDone(); await sleep(60) } await w.stop() }
  w.page._chapterTrailRead = READ; w.page.openFinish(); await sleep(60); if ((w.page.data.previewEnding || {}).show) w.page.continueLifeEnding()
  await w.until(() => passport(w), '护照'); const d = () => w.page.data.pass.data
  assert.equal(d().seen, false); await w.until(() => d().road.ok && d().ticket, '票和路'); assert.deepEqual([d().ticket.title, d().ticket.go], ['最后一件失物', '查看记录'])
  const went = [], was = wx.redirectTo; t.after(() => { wx.redirectTo = was; global.getCurrentPages = () => [] }); wx.redirectTo = (o) => { went.push(o.url); o.success({}) }; global.getCurrentPages = () => [{ route: 'pages/play/index' }]
  w.page.onPass({ type: 'done' }); w.page.onPass({ type: 'done' }); await sleep(30); assert.equal(went.length, 1); assert.match(went[0], /^\/subpackageMember\/signup\/index\?topicId=9/); assert.ok(passport(w), '换页以前就撤了护照')
})

test('「回到路线」打开原来那块完成面板，每个入口都点得到；关掉回到护照', async (t) => {
  const nav = [], w = await start(t, { done: all() }), d = () => w.page.data; await w.enter(); await w.until(() => passport(w), '护照'); w.page.onPass({ type: 'act', detail: { type: 'route' } }); await w.until(() => d().showFinish, '完成面板'); assert.ok(!passport(w)); assert.equal(w.asks.length, 0)
  const to = wx.navigateTo; t.after(() => { wx.navigateTo = to }); wx.navigateTo = (o) => { nav.push(o.url); if (o.complete) o.complete({}) }
  w.page.openSettlement({ currentTarget: { dataset: { k: 'rank' } } }); w.page.openSettlement({ currentTarget: { dataset: { k: 'rate' } } }); assert.match(nav[0], /settle\/index\?.*step=rank/); assert.match(nav[1], /step=rate/)
  w.page.setData({ finishRouteRecommendation: { topicId: 12, id: 12, title: '下一条', kind: 'topic' } }); w.page.goFinishRouteRecommendation({ currentTarget: { dataset: { k: 'topic' } } }); assert.equal(nav.length, 3, '下一条路线点不到')
  const row = fs.readFileSync(path.join(X, 'pages/play/index.wxml'), 'utf8'), sheet = row.slice(row.indexOf('class="finsheet '), row.indexOf('<cy-medal-screen')); ['openSettlement', 'goFinishRouteRecommendation', 'replayThemeSession', 'openFinishJournal', 'saveFinishCard', 'shareRouteCard', 'openRunReport', 'closeFinish'].forEach((k) => { assert.ok(sheet.includes(`bindtap="${k}"`), k); assert.equal(typeof w.page[k], 'function', k) })
  w.page.closeFinish(); await w.until(() => passport(w), '回到护照'); assert.equal(d().showFinish, false); assert.equal(d().pass.data.seen, true); assert.ok(!w.left)
  w.page.onPass({ type: 'act', detail: { type: 'route' } }); await w.until(() => d().showFinish, '还能再开'); w.page.openFinishJournal(); await w.until(() => d().showJournal, '故事回看')
})

test('从票夹重开的那本合上：回票夹；手机的返回也是合上再走', async (t) => {
  const w = await start(t, { done: all() }); await w.enter(); await w.until(() => passport(w), '护照')
  const said = [], book = { marks() {}, data: {}, onAct: (e) => said.push(e.currentTarget.dataset.type) }, sel = w.page.selectComponent; w.page.selectComponent = (s) => (s === '#passBook' ? book : sel(s))
  w.page.onPass({ type: 'back' }); assert.deepEqual(said, ['back'], '手机的返回要先合上'); book.data.leaving = true; w.page.onPass({ type: 'back' }); assert.equal(said.length, 1, '正合着又合一遍')
  const went = [], was = wx.redirectTo; t.after(() => { wx.redirectTo = was; global.getCurrentPages = () => [] }); wx.redirectTo = (o) => { went.push(o.url); o.success({}) }; global.getCurrentPages = () => [{ route: 'pages/play/index' }]
  w.page.onPass({ type: 'act', detail: { type: 'back' } }); await sleep(30); assert.equal(went.length, 1); assert.match(went[0], /signup\/index/)
})

test('走到一半点顶上的「2/7」：单章打开这一局的护照，结局不露；合上回故事原来的位置，再点还能开', async (t) => {
  const w = await start(t); await w.enter(); w.page.setData({ chapterCards: w.page.data.chapterCards.slice(0, 1) }); w.page.onPassPill(); await sleep(20); assert.ok(!passport(w), '一站都没走过也开了'); await w.stop(); await w.stop()
  w.page.setData({ chapterCards: w.page.data.chapterCards.slice(0, 1) })
  const story = () => JSON.stringify([w.page.data.chapterFull, w.page.data.chapterParas, w.page.data.chapterGameAnchor, w.page.data.order]), was = story()
  w.page.onPassPill(); await w.until(() => passport(w), '护照'); const trip = w.page.data.pass.data.trips[0]
  assert.deepEqual([trip.open, trip.done, trip.total, trip.stops.length, trip.ending], [true, 2, 8, 2, '']); assert.deepEqual(w.page.data.pass.data.actions, []); assert.ok(!w.log.includes('GET /api/play/journey/ending'), '没走完就去问了结局'); assert.ok(!w.fetched().some((f) => f.includes('playrun')))
  w.page.onPass({ type: 'act', detail: { type: 'close' } }); assert.ok(!passport(w), '书合好了没回故事'); assert.equal(story(), was); assert.ok(!w.left); assert.equal(w.page._finSeen(), false, '没走完就记成看过了')
  w.page.onPassPill(); await w.until(() => passport(w), '再点还能开'); w.page.onPass({ type: 'back' }); assert.ok(!passport(w)); assert.equal(story(), was)
})

test('走到一半、护照下不来：单章问要不要再试，不看了就留在故事里，不出完成面板', async (t) => {
  const w = await start(t, { pack: (id) => { if (/any-page\.js/.test(id)) throw new Error('没网') }, say: () => false }); await w.enter(); await w.stop(); w.page.setData({ chapterCards: w.page.data.chapterCards.slice(0, 1) }); w.page.onPassPill(); await w.until(() => w.asks.length === 1, '问'); await sleep(40)
  assert.equal(w.asks[0].cancelText, '不看了'); assert.ok(!passport(w)); assert.equal(w.page.data.showFinish, false)
})

test('自由探索走完了从票夹「查看记录」进来：护照盖在卡包上；「回到路线」卡包还在', async (t) => {
  const free = body((d) => { d.mode = 2; d.nodes.forEach((n) => { n.storyLocked = false }) }), w = await start(t, { done: all(), body: free }); w.page._byTicket = true; await w.enter(); await w.until(() => passport(w), '护照')
  const trip = w.page.data.pass.data.trips[0]; assert.deepEqual([trip.total, trip.sum && trip.sum.total], [null, null]); assert.equal(trip.done, 8)
  w.page.onPass({ type: 'act', detail: { type: 'route' } }); await sleep(30); assert.ok(!passport(w)); assert.ok(!w.left); assert.equal(w.page.data.showFinish, false)
  const b = await start(t, { done: all(), body: free }); await b.enter(); await sleep(60); assert.ok(!passport(b), '不是从票夹来的自己开了')
})

test('开了掷骰的，多章点「2/7」开章节列表；单章交给掷骰那一层开护照', async (t) => {
  const w = await start(t, { topic: 1, dice: true, rolls: [15] }); await w.enter(); let n = 0, ch = 0; w.page.onDiceBook = () => { n += 1 }; w.page.openStackOrChapters = () => { ch += 1 }; w.page.onPassPill(); await sleep(20); assert.equal(ch, 1); assert.equal(n, 0); assert.ok(!passport(w)); assert.equal(w.page._passJob, undefined)
  w.page.setData({ chapterCards: w.page.data.chapterCards.slice(0, 1) }); w.page.onPassPill(); await sleep(20); assert.equal(n, 1); assert.ok(!passport(w)); assert.equal(w.page._passJob, undefined)
})

test('分包没下来：问要不要再试；再试下来了就出护照，不试出原来的完成面板', async (t) => {
  for (const again of [true, false]) {
    let bad = true; const w = await start(t, { done: all(), pack: (id) => { if (bad && /any-page\.js/.test(id)) throw new Error('没网') }, say: () => { bad = false; return again } })
    w.page._chapterTrailRead = READ; await w.enter(); if (again) await w.until(() => passport(w), '再试以后的护照'); else await panel(w); assert.equal(w.asks.length, 1)
    if (!again) { assert.ok(!passport(w)); w.page.closeFinish() }
  }
})

test('一直下不来、一直点再试：第三次不再问，直接出原来的完成面板', async (t) => {
  const w = await start(t, { done: all(), pack: (id) => { if (/any-page\.js/.test(id)) throw new Error('没网') }, say: () => true }); w.page._chapterTrailRead = READ; await w.enter(); await panel(w); assert.equal(w.asks.length, 2); assert.ok(!passport(w))
})

test('护照挂不上：不停在黑屏，问要不要再试', async (t) => {
  const w = await start(t, { done: all(), say: () => false }); w.page._chapterTrailRead = READ; await w.enter(); await w.until(() => passport(w), '护照'); await panel(w); assert.ok(!passport(w))
})

test('圣诞颂歌：没有护照，一个分包都不取，照原来的走', async (t) => {
  const w = await start(t, { topic: 9920001, done: all() }); await w.enter(); await sleep(100)
  assert.equal(w.page.data.carol, true); assert.equal(w.page.data.pass, undefined); assert.ok(!w.fetched().some((f) => /any-page\.js|run-passport/.test(f))); assert.equal(w.page._passFinish(), false)
})

test('公里数只有 sum.km 一个来源，没有就一处都不写；服务器补的四样读到才带', () => {
  const d = { mode: 1, topicName: '最后一件失物', nodes: [1, 2, 3].map((i) => ({ nodeId: i, name: '站' + i, done: true, doneAt: T0 + i, lat: 31 + i / 100, lng: 121 })), themeBag: { items: [{ id: 'a', name: '伞' }] } }
  const with_ = any.tripOf(d, { sum: { km: 3.24, minutes: 5 } }), none = any.tripOf(d, { sum: { minutes: 5 } }); assert.deepEqual([with_.km, with_.sum.km], ['3.2', 3.2]); assert.equal(none.km, '', '拿坐标顶了'); assert.ok(!('km' in none.sum)); assert.doesNotMatch(require('../../subpackagePass/run-passport/kit.js').mrz(none), /\dM/)
  ;['steps'].forEach((k) => assert.ok(!(k in none.sum), k)); assert.equal(none.got, null); assert.deepEqual(none.items.map((q) => !!q.missed), [false])
  const book = require('../../pages/play/utils/dice-book.js'), page = { data: d, _reviewOrderedNodes: () => [], _reviewDistanceKm: () => 1, _runElapsedSeconds: () => 60 }, more_ = { steps: 900, badgeTotal: 4, cards: [{ name: '卡', image: '' }], missed: ['a', '不许露的编号', '不许露的编号'] }
  const more = any.tripOf(d, { sum: book.sumOf(page, null, more_), got: book.gotOf(page, [], more_), report: { book: more_ } })
  assert.equal(more.sum.steps, 900); assert.equal(more.got.badgeTotal, 4); assert.equal(more.got.cards.length, 1); assert.deepEqual(more.items[1], { id: 'missed0', name: '', url: '', missed: true }); assert.equal(more.items.length, 2, '拾到的又印了一遍，或者同一样印了两遍'); assert.doesNotMatch(JSON.stringify(more), /不许露/)
})

test('护照上没有「走了 … 公里」', () => {
  const dir = path.join(X, 'subpackagePass/run-passport'), walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((q) => (q.isDirectory() ? walk(path.join(d, q.name)) : /\.(js|wxml)$/.test(q.name) ? [path.join(d, q.name)] : []))
  walk(dir).forEach((f) => assert.doesNotMatch(fs.readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, ''), /走了[^'"`]{0,12}公里/, f))
})

test('自由探索不写「共几站」；没有的不占位；一站都没走过没有护照', () => {
  const node = (i, more) => ({ nodeId: i, name: `${i} · 旧书店${i}`, done: true, doneAt: T0 + i * 6e5, lat: 0, lng: 0, ...more })
  const d = { mode: 2, topicName: '样例街区', nodes: [node(1), node(2), node(3, { done: false })] }, trip = any.tripOf(d, { id: 's' })
  assert.deepEqual([trip.done, trip.total, trip.km, trip.date], [2, null, '', '2026.12.23']); assert.equal(require('../../subpackagePass/run-passport/kit.js').nth(trip), '2 站')
  assert.deepEqual([trip.items, trip.clues, trip.photos, trip.said, trip.ending], [[], [], [], '', '']); assert.doesNotMatch(JSON.stringify(trip) + require('../../subpackagePass/run-passport/kit.js').mrz(trip), /undefined|NaN/)
  assert.equal(M.contents(trip).line.names.length, 2); assert.equal(any.tripOf({ nodes: [node(1, { done: false })] }, {}), null)
})

test('外观对照：现有的每一种外观、每一档配色都有护照', () => {
  look.STYLES.forEach((s) => look.PALETTES.forEach(([p]) => { const q = passLook(look.normalizeLook({ style: s.value, palette: p })); assert.deepEqual([q.look, q.pal], [s.value.toLowerCase(), p.toLowerCase()]); assert.ok(TABLE[s.value][p]) }))
  assert.deepEqual(passLook(look.normalizeLook({ style: 'STARDUST', palette: 'XMAS' })), { look: 'stardust', pal: 'blue' }); assert.deepEqual(passLook(look.normalizeLook(null)), { look: 'stardust', pal: 'default' }); assert.deepEqual(passLook(null), { look: 'stardust', pal: 'default' })
})

test('两排按钮：「分享」、路线卡那面的「保存图片」「分享」都在上排，「回到路线」在下排，每一面位置一样，不压书、不出屏', () => {
  const K = require('../../subpackagePass/run-passport/kit.js'), css = fs.readFileSync(path.join(X, 'subpackagePass/run-passport/index.wxss'), 'utf8'), num = (re) => +re.exec(css)[1]
  const foot = num(/is-column \{[^}]*bottom: calc\((\d+)rpx/), high = num(/is-column \.rp__act \{[^}]*height: min\((\d+)rpx, 40px\)/), gap = num(/is-column \.rp__act \+ \.rp__act \{[^}]*margin-top: (\d+)rpx/)
  assert.equal(num(/is-column \.rp__pair \{[^}]*height: min\((\d+)rpx, 40px\)/), high); assert.equal(num(/is-column \.rp__pair \+ \.rp__act \{[^}]*margin-top: (\d+)rpx/), gap); assert.ok(foot >= 0)
  for (const [sw, sh, safe] of [[320, 568, 0], [360, 640, 0], [375, 667, 0], [414, 736, 0], [375, 812, 34], [390, 844, 34], [430, 932, 34]]) {
    const Z = K.measure(sw, sh), F = K.fit(Z, K.FOOT), P = K.pose(1, 0, Z), low = Math.max(...[-1, 1].map((k) => P.go([k * (Z.W / 2 + Z.E), Z.H + Z.E, -13], F.s)[1])) + sh / 2 + F.open[1], top = sh - safe - (foot + gap) * sw / 750 - 2 * Math.min(high * sw / 750, 40)
    assert.ok(low <= top, `${sw}×${sh} 书到 ${low.toFixed(1)}，按钮从 ${top.toFixed(1)} 起`)
  }
})

test('故事页的接线：点了才挂，占位是空 view，不改 app.json', () => {
  const read = (f) => fs.readFileSync(path.join(X, f), 'utf8'), json = JSON.parse(read('pages/play/index.json'))
  assert.deepEqual([json.usingComponents['run-passport'], json.componentPlaceholder['run-passport']], ['/subpackagePass/run-passport/index', 'view'])
  assert.match(read('pages/play/index.wxml'), /<view wx:if="\{\{pass\.on\}\}"[^>]*><run-passport id="passBook"/)
  const rule = JSON.parse(read('app.json')).preloadRule; assert.ok(!Object.entries(rule).some(([k, v]) => /^pages\/play\/index|signup/.test(k) && v.packages.includes('subpackagePass')))
})
