'use strict'
// 从票夹到票夹中间接的地方：等请求的时候不撤成黑底的加载页、不停住；继续游戏、查看记录不走黑场；半路退出来还是那张票。画面在 artifacts-join/看 里用浏览器走。
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), Module = require('node:module')
const X = path.join(__dirname, '../..'), E = path.join(X, 'subpackagePass/enter'), read = (f) => fs.readFileSync(path.join(X, f), 'utf8')
const run = require(path.join(E, 'run.js')), tick = async (n = 8) => { for (let i = 0; i < n; i += 1) await new Promise((f) => setImmediate(f)) }
const load = (file, fake) => { const m = new Module(file); m.filename = file; m.paths = []; const real = m.require.bind(m); m.require = (k) => fake[k] || real(k); m._compile(fs.readFileSync(file, 'utf8'), file); return m.exports }

/* ---------- 票夹页 ---------- */
let owner = '7', sent = [], signup
const G = {}, was = { getApp: global.getApp, Page: global.Page, wx: global.wx }
global.getApp = () => ({ globalData: G, getImgUrl: (s) => s, getUserID: () => owner, getPageSize: () => 10, getTotalPage: (t, n) => Math.ceil(t / n), getRequestErrorMessage: (r, s) => s, sendRequest: (q) => sent.push(q) })
global.Page = (p) => { signup = p }; global.wx = { getStorageSync: () => '', setStorageSync() {}, showToast() {} }
require(path.join(X, 'subpackageMember/signup/index.js'))
test.after(() => Object.assign(global, was))
const row = (o, topic) => Object.assign({ id: 31, ownerType: 1, ownerId: 4, registrationStatus: 2, paymentStatus: 2, usableState: 'USABLE', usableUntil: null, clearState: 'NOT_CLEARED', topicCompleted: false, memberPhone: '样例手机号', qrcode: '样例入场码',
  cmsTopic: Object.assign({ id: 4, name: '样例路线', imgUrl: 'a.jpg', productType: 1, diceOn: true, lookJson: '{"style":"PAPER"}', intro: '介绍' }, topic) }, o)
function open(options = {}) {
  sent = []; const vm = { ...signup, data: structuredClone(signup.data), seen: [], opened: [] }
  vm.setData = function (p, cb) { for (const [k, v] of Object.entries(p)) if (!/[.[]/.test(k)) this.data[k] = v; const d = this.data, t = d.ticketList[d.currentSwiperTicket]; this.seen.push(d.walletState === 'ready' ? (t ? t.wKey + ' ' + t.wGo : '空') : d.walletState); if (cb) cb() }
  ;['_prefetchPlay', '_glassSync', '_lightStart', '_waitLogin', '_deckSend'].forEach((k) => { vm[k] = () => {} }); vm._openTicket = (t) => vm.opened.push(t.wKey)
  vm.onLoad(options); vm.onShow(); return vm
}
const lists = () => sent.filter((q) => q.url === '/api/registration/list'), list = (vm, rows) => lists().forEach((q) => q.success({ code: 200, data: q.data.owner_type === 1 ? { rows, total: rows.length } : { rows: [], total: 0 } }))
const tap = (vm) => vm.goTicket({ currentTarget: { dataset: { index: vm.data.currentSwiperTicket, go: 1 } } })

test('开了掷骰的「继续游戏」「查看记录」：不走黑场，拿票夹的图盖着换页；也不在停着的时候备进场', () => {
  global.wx.getStorageSync = (k) => (k === 'cy_run_progress' ? { 31: 2 } : '')
  try {
    for (const [r, go] of [[row(), '继续游戏'], [row({ topicCompleted: true, clearState: 'CLEARED' }), '查看记录']]) {
      const vm = open(); list(vm, [r]); const t = vm.data.ticketList[0], went = []; assert.equal(t.wGo, go); assert.equal(t.wEnter, undefined); assert.equal(t.wSoft, 'PAPER')
      vm._enterGo = (x) => went.push(x.wKey); tap(vm); assert.deepEqual(went, ['topic-31']); assert.equal(vm.data.entering, false, '没有铺黑'); clearTimeout(vm._goTimer)
    }
  } finally { global.wx.getStorageSync = () => '' }
})
test('没开掷骰、圣诞颂歌：照旧，一样东西都不多带', () => {
  for (const r of [row({}, { diceOn: false }), row({ topicCompleted: true }, { diceOn: false }), row({ ownerId: 9920001, topicCompleted: true }, { id: 9920001 })]) { const vm = open(); list(vm, [r]); vm.data.ticketList.forEach((t) => assert.ok(!('wSoft' in t) && !('wEnter' in t))) }
})
test('按下「开始游戏」当场就有反应：进场的分包一直没来，票也马上浮起来、按钮换成条', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] }); const vm = open(); list(vm, [row()]); vm._enterLoad = () => new Promise(() => {})
  const js = read('subpackageMember/signup/index.js'); assert.match(js, /if \(typeof require\.async !== 'function'\) \{ plain\(\); return; \}/)
  const f = new Function('toast', 'require', 'setTimeout', 'clearTimeout', 'return function ' + js.slice(js.indexOf('_enterGo(item, kind) {'), js.indexOf('  /* 点了、还在等:票浮起来')).trim().replace(/},$/, '}'))(() => {}, { async() {} }, setTimeout, clearTimeout)
  f.call(vm, vm.data.ticketList[0], 'topic'); assert.equal(vm.data.enterWait, 'rise'); assert.ok(vm.data.enterBar > 0)
  t.mock.timers.tick(20100); assert.equal(vm.data.enterAgain, true, '20 秒没到，写再试一次')
})
test('半路退出来新开的票夹：读票以前就是那张票，读得慢、断网都不露灰壳；一次用完', () => {
  const note = () => ({ key: '_topic', row: row(), owner: '7', topicId: 4 })
  for (const how of ['慢', '断网']) {
    G.enterTicket = note(); const vm = open({ topicId: '4' }), at = vm.seen.findIndex((s) => s !== 'loading'); assert.equal(vm.data.walletState, 'ready', how); assert.equal(G.enterTicket, null)
    if (how === '断网') lists().forEach((q) => q.fail({ errMsg: '样例失败' }, 500)); else list(vm, [row({ id: 40, ownerId: 5 }, { id: 5, name: '别的' }), row()])
    assert.deepEqual([...new Set(vm.seen.slice(at))], ['topic-31 开始游戏'], how); clearTimeout(vm._handTimer)
  }
  for (const [o, e] of [[{ topicId: '5' }, note()], [{}, note()], [{ topicId: '4' }, { ...note(), owner: '8' }]]) { G.enterTicket = e; const vm = open(o); assert.equal(vm.data.walletState, 'loading', '不是这张、不是这个人：照旧读'); assert.equal(G.enterTicket, null) }
})
test('这一趟走完了才退出来的：按钮从头到尾是「查看记录」', () => {
  G.enterTicket = { key: '_topic', row: row(), owner: '7', topicId: 4 }; G.playPage = { data: { allDone: true, topicId: 4 } }
  try { const vm = open({ topicId: '4' }), at = vm.seen.findIndex((s) => s !== 'loading'); list(vm, [row()]); assert.deepEqual([...new Set(vm.seen.slice(at))], ['topic-31 查看记录']); clearTimeout(vm._handTimer) } finally { G.playPage = null }
})

/* ---------- 换页那几句 ---------- */
test('继续游戏：按钮在哪、这张票都带过去；手机号、入场码、介绍不带', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] })
  const cv = () => ({ width: 1, height: 1, getContext: () => ({ drawImage() {}, getImageData: () => ({ data: new Uint8Array(32) }) }) }), app = {}, gone = [], keep = [global.wx, global.getApp]; t.after(() => { [global.wx, global.getApp] = keep })
  global.getApp = () => ({ globalData: app }); global.wx = { getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844, pixelRatio: 2 }), createOffscreenCanvas: cv, canvasToTempFilePath: (q) => q.success({ tempFilePath: '/a.jpg' }), redirectTo: (q) => gone.push(q.url), createSelectorQuery: () => { let one = false; const q = { in: () => q, select: (s) => { one = s === '.wl-start'; return { fields: () => q } }, exec: (f) => f(one ? [{ left: 75, top: 700, width: 240, height: 54 }] : []) }; return q } }
  const W = load(path.join(E, 'wallet.js'), { './stuff.js': { early() {}, palOf: () => 'default' }, './page-shot.js': { MOST: 1365, shot: async () => ({ canvas: cv(), boxes: [] }), flat: async () => ({ canvas: cv(), boxes: [] }) }, './ahead.js': { pack: async () => true, has: () => true, warm: async () => {} }, '../../utils/pet-choice.js': { current: () => 'peng' } })
  const page = { _walletOwner: '7', _topic: { list: [row()] }, data: { ticketList: [{ id: 31, wKey: 'topic-31', wSoft: 'PAPER', ownerId: 4 }], currentSwiperTicket: 0, glassOn: true, glassWant: true, navTop: 0, navH: 0 }, _glass: { dpr: 2 }, setData(o, f) { Object.assign(this.data, o); if (f) f() }, _enterLift() {}, _enterBar() {}, _enterDrop: async () => {} }
  run.take(); W.create(page).go('/play', () => assert.fail('不该照平常开页')); for (let i = 0; i < 12; i += 1) { t.mock.timers.tick(100); await tick() }
  assert.deepEqual(gone, ['/play']); assert.equal(app.enter.short, true); const note = run.take(); assert.equal(note.look, 'PAPER'); assert.deepEqual(note.go, { x: 75, y: 700, w: 240, h: 54 })
  assert.equal(app.enterTicket.row.id, 31); assert.equal(app.enterTicket.topicId, 4); assert.equal(app.enterTicket.row.cmsTopic.diceOn, true); assert.doesNotMatch(JSON.stringify(app.enterTicket), /手机号|入场码|介绍/)
})

/* ---------- 故事页那半 ---------- */
/** 盖着图等的那一条路（画布那条路等的是同一个 ready、more）。钟是假的 */
function cover(t, data, button, pic = 'a') {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] }); const keep = global.wx; t.after(() => { global.wx = keep }); global.wx = { createOffscreenCanvas: () => ({}) }
  const log = [], page = { data: Object.assign({ loading: true, order: 'enter', dice: { on: true, ready: true } }, data), setData(o) { for (const [k, v] of Object.entries(o)) if (k.startsWith('enterIn.')) (this.data.enterIn = this.data.enterIn || {})[k.slice(8)] = v; else this.data[k] = v }, selectComponent: () => null, _diceFail: () => log.push('换按钮版'), reloadPlay() { log.push('再读'); this.data.emptyTip = ''; this.data.loading = true } }
  const g = load(path.join(E, 'game.js'), { './stuff.js': {}, './land.js': {}, './page-shot.js': { MOST: 1365 } }).create(page, { note: { look: 'PAPER', short: true, pic, go: button === undefined ? { x: 1, y: 2, w: 3, h: 4 } : button }, done: () => { log.push('落地'); if (page.data.order === 'enter') page.data.order = 'dice' }, away() {} })
  return { page, log, g, go: (ms) => { for (let n = 0; n < ms; n += 50) t.mock.timers.tick(50) } }
}
test('短版没量到按钮，断网后露出正文里的重试，不把不能点的图一直盖在上面', t => {
  const c = cover(t, { loading: false, emptyKind: 'error', emptyTip: '离线', dice: {} }, null)
  c.go(2000)
  assert.equal(c.page.data.enterIn.on, false)
  assert.equal(c.page.data.emptyKind, 'error')
  assert.ok(c.page.data.emptyTip)
  assert.deepEqual(c.log, ['落地'])
})

test('局状态请求一直没回话，点重试只重读局状态，不重复开局', t => {
  const c = cover(t)
  c.page.data.loading = false
  c.page._diceSoon = { over: false, busy: true }
  c.page._diceEarly = () => { c.log.push('读局'); c.page._diceSoon = { over: true } }
  c.go(8100); c.g.tap(2, 3); c.go(100)
  assert.deepEqual(c.log, ['读局', '落地'])
})

test('盖图重试：骰子包没回话，点再试一次重新取包，保留票和已读局', t => {
  const c = cover(t, { loading: false, dice: { on: true, ready: false } }, { x: 100, y: 600, w: 170, h: 40 })
  const run = c.page._diceSoon = { over: true }
  c.page._diceFetch = () => c.log.push('取包')
  c.go(8200)
  assert.equal(c.page.data.enterIn.again, true)
  c.g.tap(150, 610); c.g.tap(150, 610)
  assert.deepEqual(c.log, ['取包'])
  assert.equal(c.page._diceSoon, run)
  c.page.data.dice.ready = true; c.go(100)
  assert.deepEqual(c.log, ['取包', '落地'])
})

test('正文读了 11 秒才来：一直盖着，不在第 8 秒撤成黑底的加载页；按钮的条一直在', (t) => {
  const c = cover(t); c.go(11000); assert.deepEqual(c.log, []); assert.deepEqual(c.page.data.enterIn.bar, { x: 1, y: 2, w: 3, h: 4 }); c.page.data.loading = false; c.go(100); assert.deepEqual(c.log, ['落地'])
})
test('这一局还没读回来：不落地，不停在落地以后等；回来了马上落', (t) => {
  const c = cover(t), soon = c.page._diceSoon = { busy: true, over: false }; c.page.data.loading = false; c.go(9000); assert.deepEqual(c.log, []); soon.busy = false; soon.over = true; c.go(100); assert.deepEqual(c.log, ['落地'])
})
test('一直没回话也有头：8 秒按钮写「再试一次」，票不撤、不露加载页；点了再读一遍，条接着走；左上返回随时能走', (t) => {
  const c = cover(t); c.go(7900); assert.ok(!c.page.data.enterIn.again); c.go(300); assert.equal(c.page.data.enterIn.again, true); c.go(40000); assert.deepEqual(c.log, [], '不自己撤')
  c.g.tap(200, 500); assert.deepEqual(c.log, [], '点别处不算'); c.g.tap(2, 3); assert.deepEqual(c.log, ['再读']); assert.equal(c.page.data.enterIn.again, false); c.page.data.loading = false; c.go(100); assert.deepEqual(c.log, ['再读', '落地'])
})
test('断网那一会儿：盖着自己再读，网好了接着走；一直没好就停在票上写「再试一次」，不无限地读', (t) => {
  const c = cover(t), cut = () => Object.assign(c.page.data, { loading: false, emptyTip: '网络异常，请重试', emptyKind: 'error' })
  cut(); c.go(900); assert.deepEqual(c.log, []); c.go(300); assert.deepEqual(c.log, ['再读']); c.page.data.loading = false; c.go(100); assert.deepEqual(c.log, ['再读', '落地'])
  t.mock.timers.reset(); const d = cover(t); for (let i = 0; i < 400; i += 1) { if (d.page.data.loading) Object.assign(d.page.data, { loading: false, emptyTip: '网络异常，请重试', emptyKind: 'error' }); d.go(50) }
  assert.deepEqual(d.log, ['再读', '再读', '再读', '再读', '再读']); assert.equal(d.page.data.enterIn.again, true)
})
test('登录过期、没报名：不是断网，不自己再读，马上露出来', (t) => { const c = cover(t, { loading: false, emptyTip: '登录已过期', emptyKind: 'auth' }); c.go(100); assert.deepEqual(c.log, ['落地']) })
test('演着的那一条路：请求还在路上，等满 8 秒也接着往前飘；到 30 秒为止', () => {
  for (const [more, end] of [[() => true, 30000], [undefined, 8000]]) {
    run.resetGrade(); const K = run.kit('PAPER'), q = []; let n = 0, late = 0
    const g = run.play({ kit: K, half: { draw() {}, wait() {}, off() {} }, side: 'back', raf: (f) => q.push(f), now: () => n, ready: () => false, more, onLate: () => { late = g.waited }, onEnd() {} })
    while (q.length && n < 60000) { n += 16; q.shift()() }
    assert.ok(late >= end && late < end + 100, String(late))
  }
})
test('这一局趁路上先读：总控头一次读就用它，不再问一遍；主题号是字是数都认；别的照发', async () => {
  const asked = [], dice = require(path.join(X, 'pages/play/utils/dice-run.js')), m = dice.methods((url, method, data) => { asked.push(url); return Promise.resolve({ code: 200, data: { n: asked.length } }) }, {}), at = '/api/play/check/run/state'
  const p = { ...m, _enterOn: true, _routeState: { sessionId: 's1', version: 1 }, data: { topicId: '4', dice: { pet: 'peng' } } }
  p._diceEarly(); assert.equal(p._diceSoon.busy, true); await tick(); assert.equal(p._diceSoon.over, true)
  assert.equal((await p._diceSend(at, 'GET', { topicId: 4, sessionId: 's1', pet: 'peng' })).data.n, 1); assert.equal(asked.length, 1); await p._diceSend(at, 'GET', { topicId: 4, sessionId: 's1', pet: 'peng' }); assert.equal(asked.length, 2, '第二次照常读')
  p._diceEarly(); await tick(); await p._diceSend(at, 'GET', { topicId: 4, sessionId: 's2', pet: 'peng' }); assert.equal(asked.length, 4, '不是同一局：不用先读的那份')
  assert.match(read('pages/play/utils/dice-run.js'), /if \(this\._enterOn\) this\._diceEarly\(\)/)
})
test('先读的那一趟断了：隔一秒再读；盖着的那一层撤了就不再读', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] }); let n = 0; const m = require(path.join(X, 'pages/play/utils/dice-run.js')).methods(() => { n += 1; return Promise.resolve({ netFail: true }) }, {}), p = { ...m, _enterOn: true, data: { topicId: 4, dice: { pet: 'peng' } } }
  p._diceEarly(); await tick(); assert.equal(n, 1); assert.equal(p._diceSoon.busy, false); assert.equal(p._diceSoon.over, false); t.mock.timers.tick(1000); await tick(); assert.equal(n, 2); p._enterOn = false; t.mock.timers.tick(1000); await tick(); assert.equal(n, 3); assert.equal(p._diceSoon.over, true); t.mock.timers.tick(5000); await tick(); assert.equal(n, 3)
})
test('交接图盖着的时候接着往前推：画布查到了才推（第一格已经在屏上），撤图时慢慢收回', () => {
  const js = read('subpackagePass/enter/game.js'), css = read('pages/play/index.wxss'); assert.ok(js.indexOf("throw new Error('enter 没有画布')") < js.indexOf('set({ near: 1 })')); assert.match(js, /set\(\{ pic: '', near: 2 \}\)/)
  assert.match(css, /\.enter-in\.is-near1 \{ transform: scale\(1\.05\); transition: transform 4s/); assert.match(css, /\.enter-in\.is-near2 \{ transform: scale\(1\); transition: transform \.9s/); const K = run.KITS; Object.keys(K).forEach((k) => { const q = run.kit(k); assert.ok(q.MS - q.HAND > 1200, k + ' 收回来得及') })
})

/* ---------- 组长字条 12:50、13:00、13:10：同一条线路两张票；查看记录 ---------- */
const story = require(path.join(X, 'pages/playrun/story/wallet.js')), SEAT = { invitationId: 9, ownerType: 1, ownerId: 4, topicName: '样例路线', topicCover: 'a.jpg' }
async function handed(o) {
  const put = [], w = story.createWallet({ page: { data: { regId: o.reg || '', topicId: 4, topicName: '样例路线', topicCover: 'a.jpg', productType: 1 } }, put: (t) => put.push(t), send: async (url) => (/registration\/info/.test(url) ? { code: 200, data: row() } : /registration\/list/.test(url) ? { code: 200, data: { rows: o.rows || [], total: 1 } } : { code: 200, data: o.seats || [] }) })
  w.ready(); await tick(); return { hand: w.hand('7'), put }
}
/** 列表按 order 先后回来，屏上每一格是什么：哪张票、标签、按钮、类型、第几张 */
function land(h, order, rows, seats, reg) {
  G.walletHand = h; const vm = open(reg ? { topicId: '4', regId: '31' } : { topicId: '4' }), seen = [], set = vm.setData, look = () => { const t = vm.data.ticketList[vm.data.currentSwiperTicket]; seen.push(t ? [t.wTag, t.wGo, t.wSub, t.wImg].join() : '空') }
  look(); vm.setData = function (p, cb) { set.call(this, p, cb); look() }
  for (const k of order) { if (k === 's') { sent.find((q) => /claim-phone/.test(q.url)).success({}); sent.filter((q) => /seat-invitations\/mine/.test(q.url)).pop().success({ code: 200, data: structuredClone(seats) }) } else lists().filter((q) => q.data.owner_type === (k === 't' ? 1 : 2)).pop().success({ code: 200, data: k === 't' ? { rows: structuredClone(rows), total: rows.length } : { rows: [], total: 0 } }) }
  clearTimeout(vm._handTimer); return { vm, seen: [...new Set(seen)] }
}
const ORDERS = [['s', 't', 'a'], ['t', 's', 'a'], ['a', 's', 't'], ['a', 't', 's'], ['s', 'a', 't'], ['t', 'a', 's']]
test('只有同伴席位、刚走完：回票夹从头到尾「已通关」「查看记录」，票不换样；老服务器没有那两格也一样', async () => {
  for (const order of ORDERS) { const { hand, put } = await handed({ seats: [SEAT] }); assert.equal(hand.key, '_seat'); assert.equal(hand.row.topicCompleted, true); const { vm, seen } = land(hand, order, [], [SEAT]); assert.deepEqual(seen, ['已通关,查看记录,同伴席位,a.jpg'], order.join('')); assert.equal(put.at(-1).sub, '同伴席位'); assert.equal(vm.data.ticketList.length, 1) }
})
test('两张票都在、没带报名号：交回去的是自己那张；谁先回来都不换样、位置不动', async () => {
  for (const order of ORDERS) { const { hand, put } = await handed({ seats: [SEAT], rows: [row()] }); assert.equal(hand.key, '_topic'); assert.equal(hand.row.id, 31); assert.equal(put.at(-1).sub, '城市定向'); const { vm, seen } = land(hand, order, [row()], [SEAT]); assert.deepEqual(seen, ['已通关,查看记录,城市定向,a.jpg'], order.join('')); assert.equal(vm.data.ticketList[vm.data.currentSwiperTicket].id, 31) }
})
test('带报名号：只认那个号，席位、同一条线路的别的单先到都不顶掉它', async () => {
  for (const order of ORDERS) { const { hand } = await handed({ reg: '31', seats: [SEAT], rows: [row({ id: 77 })] }); assert.equal(hand.row.id, 31); const { vm, seen } = land(hand, order, [row({ id: 77 }), row()], [SEAT], true); assert.deepEqual(seen, ['已通关,查看记录,城市定向,a.jpg'], order.join('')); assert.equal(vm.data.ticketList[vm.data.currentSwiperTicket].id, 31) }
})
test('新服务器带了已通关两格的同伴席位：平时进票夹也写「已通关」；没走完的不写', () => {
  for (const [o, go] of [[{ topicCompleted: true, clearState: 'CLEARED' }, '已通关,查看记录'], [{ topicCompleted: false, clearState: 'NOT_CLEARED' }, '未通关,开始游戏'], [{}, ',开始游戏']]) { const { vm } = land(null, ['s', 't', 'a'], [], [{ ...SEAT, ...o }]), t = vm.data.ticketList[0]; assert.equal([t.wTag, t.wGo].join(), go) }
})
test('封面先取到手机里：护照那张票、落回去的票第一格就用它；取不到照旧用原来的地址', async () => {
  let got; global.wx.getImageInfo = (o) => { got = o }
  try {
    const { hand, put } = await handed({ reg: '31' }); assert.equal(got.src, 'a.jpg'); assert.equal(put.at(-1).image, 'a.jpg'); got.success({ path: '手机里/a.jpg' }); assert.equal(put.at(-1).image, '手机里/a.jpg')
    const { seen } = land(hand, ['a', 't', 's'], [row()], [], true); assert.deepEqual(seen, ['已通关,查看记录,城市定向,手机里/a.jpg'])
  } finally { delete global.wx.getImageInfo; G.ticketPic = null }
})
test('「查看记录」直接到护照：护照第一格画出来以前，票夹那张图一直盖着；画不出来、换了静态画面也揭开', (t) => {
  for (const still of [false, true]) {
    const c = cover(t), book = { data: { ready: false } }, stage = { data: {}, selectComponent: (s) => (s === '#run-passport' && !still ? book : null) }; c.page.selectComponent = () => stage
    c.page.data.loading = false; c.page.data.dice.scene = 'boot'; c.go(100); c.page.data.dice.scene = 'passport'; c.page.data.order = 'read'; c.go(5000); assert.notEqual(c.page.data.enterIn.on, false); assert.equal(c.page.data.enterIn.fade, undefined, '还没开始淡')
    if (still) stage.data.still = {}; else book.data.ready = true
    c.page.data.chEnter = 'on'; c.go(2000); assert.equal(c.page.data.enterIn.fade, undefined, '章名那几下总控还藏着'); c.page.data.chEnter = ''; c.go(3000); assert.equal(c.page.data.enterIn.on, false); t.mock.timers.reset()
  }
})
test('翻开的护照自己有返回：故事页那颗让开；头一回演的那次、别的画面照旧', () => {
  const m = require(path.join(X, 'pages/play/utils/dice-run.js')).methods(() => {}, {}), set = [], p = { ...m, data: { dice: { on: true } }, _diceStage: { data: { d: { 'run-passport': { seen: true } } } }, setData(o) { set.push(o['dice.ownBack']); this.data.dice.ownBack = o['dice.ownBack'] } }
  p._diceOwnBack('ending'); p._diceOwnBack('passport'); p._diceOwnBack('passport'); p._diceOwnBack('read'); p._diceStage.data.d['run-passport'].seen = false; p._diceOwnBack('passport'); p._diceOwnBack('book'); assert.deepEqual(set, [true, false, true])
  assert.match(read('pages/play/index.wxml'), /class="rd-back [^>]*dice\.ownBack \? ';visibility:hidden'/)
})

/* ---------- 组长字条 13:20：查看记录，从哪来回哪去 ---------- */
const flow = require(path.join(X, 'pages/playrun/components/run-stage/engine/flow.js')), DONE = require(path.join(X, '../contract/dice-run/samples.json'))['圆满']
test('从票夹「查看记录」来的：护照合上说「演完了」，回票夹；从故事页开的照旧回故事', () => {
  for (const [home, told, scene] of [[true, ['passport-done'], 'passport'], [false, [], 'read']]) {
    let s = flow.create({ taleDone: true, book: false, home }); const said = [], go = (e) => { const r = flow.next(s, e); s = r.state; said.push(...r.tell.map((x) => x.type)); return r }
    const a = go({ type: 'begin' }).ask; go({ type: 'answer', id: a.id, res: { ok: true, run: DONE } }); assert.equal(s.scene, 'passport'); said.length = 0
    go({ type: 'act', name: 'back', payload: {} }); assert.deepEqual(said.filter((x) => x === 'passport-done'), told); assert.equal(s.scene, scene)
  }
})
test('手机的返回手势和左上返回一样：叫护照自己合上；它还没画好就直接回票夹', () => {
  const m = require(path.join(X, 'pages/play/utils/dice-run.js')).methods(() => {}, {}), log = [], book = { data: { ready: true }, onAct: (e) => log.push(e.currentTarget.dataset.type) }
  const p = { ...m, _diceRecord: true, data: { order: 'read', dice: { on: true, ready: true, scene: 'passport' } }, _diceStage: { selectComponent: () => book }, _diceTell: (n) => log.push('故事 ' + n), _diceGoWallet: () => log.push('回票夹') }
  assert.equal(p._diceBack(), true); book.data.ready = false; assert.equal(p._diceBack(), true); p._diceRecord = false; assert.equal(p._diceBack(), true); assert.deepEqual(log, ['back', '回票夹', '故事 back'])
})
test('从票夹进来的，那张票一开始就给护照：封面、字都有，不是灰板', async () => {
  G.enterTicket = { key: '_topic', row: row({ topicCompleted: true }), owner: '7', topicId: 4, record: true }
  try { const put = [], w = story.createWallet({ page: { data: { regId: '31', topicId: 4, topicName: '' } }, put: (t) => put.push(t), send: () => new Promise(() => {}) }); w.ready(); assert.deepEqual([put[0].image, put[0].title, put[0].go, put[0].sub], ['a.jpg', '样例路线', '查看记录', '城市定向']); assert.equal(w.hand('7').row.id, 31) } finally { G.enterTicket = null }
})
test('停在走完的票上就先读；故事页拿那一份，不再问；换了人、换了线路、放久了、用过了都不拿', () => {
  const m = require(path.join(X, 'pages/play/utils/dice-run.js')).methods(() => {}, {}), p = { ...m, _enterFrom: true, _playMember: () => '7', data: { topicId: 4 } }, job = Promise.resolve(1), put = (o) => { G.recordSoon = { topicId: '4', owner: '7', at: Date.now(), nodes: job, ...o } }
  try { put(); assert.equal(p._diceSoonOf('nodes'), job); assert.equal(p._diceSoonOf('nodes'), null); for (const o of [{ owner: '8' }, { topicId: '5' }, { at: Date.now() - 61000 }]) { put(o); assert.equal(p._diceSoonOf('nodes'), null) } put(); p._enterFrom = false; assert.equal(p._diceSoonOf('nodes'), null) } finally { G.recordSoon = null }
  assert.match(read('pages/play/index.js'), /const soon = first && this\._diceSoonOf\('nodes'\)/); assert.match(read('subpackageMember/signup/index.js'), /this\._enter\.peek\(\)/)
})

test('WebView 续玩从黑底直接淡入正文，章门定位时不露票或进度条', t => {
  const c = cover(t, { loading: false, chapterParas: [{}] }, undefined, '')
  const d = c.page.data
  d.order = 'gate'
  c.go(300)
  assert.ok(!d.enterIn.pic && !d.enterIn.card && !d.enterIn.bar)
  assert.equal(d.enterIn.fade, undefined)
  d.order = 'read'
  c.go(200)
  assert.equal(d.enterIn.fade, 0)
  assert.equal(d.enterIn.ms, 400)
  assert.notEqual(d.enterIn.on, false, '淡完才卸')
  assert.match(read('pages/play/index.wxml'), /transition:opacity ' \+ enterIn.ms \+ 'ms linear/)
  c.go(500)
  assert.equal(d.enterIn.on, false)
})

test('WebView 续玩等待过久仍能看见重试，按键会重新读取', t => {
  const c = cover(t, {}, undefined, '')
  c.go(8300)
  assert.equal(c.page.data.enterIn.again, true)
  assert.ok(c.page.data.enterIn.bar)
  c.g.tap(2, 3)
  assert.deepEqual(c.log, ['再读'])
  c.g.off()
})

test('WebView 票夹局状态只交接同一个登录代次和局号，取走即失效', () => {
  const m = require(path.join(X,'pages/play/utils/dice-run.js')).methods(()=>{},{})
  const p = {...m,_enterFrom:true,_routeState:{sessionId:33},_playMember:()=>7,data:{topicId:4}}
  const job = Promise.resolve(1)
  try {
    G.recordSoon = {topicId:'4',owner:'7',at:Date.now(),epoch:'1',sessionId:'34',state:job}
    assert.equal(p._diceSoonOf('state'),null)
    G.recordSoon.epoch='0'
    assert.equal(p._diceSoonOf('state'),null)
    G.recordSoon.sessionId='33'
    assert.equal(p._diceSoonOf('state'),job)
    assert.equal(p._diceSoonOf('state'),null)
  } finally { G.recordSoon=null }
})

for (const end of ['淡入','卸载','超时']) test('续玩站卡测量优先，'+end+'释放舞台', async t => {
  const c = cover(t,{loading:false,doneCount:3,chapterParas:[{}],dice:{on:true,ready:false,seat:{see:true}}},undefined,'')
  const d = c.page.data
  d.order = 'gate'
  let mounted = false
  const stage = c.g.beforeStage().then(()=>{ mounted=true })
  c.go(200)
  await Promise.resolve()
  assert.ok(!mounted)
  if(end==='卸载') c.g.off()
  if(end==='淡入') d.order='read'
  c.go(end==='超时'?900:100)
  await stage
  if(end==='淡入') assert.equal(d.enterIn.ms,400)
})
