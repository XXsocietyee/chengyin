'use strict'
// 开了掷骰的主题，老块一格都不露：真页面、真题壳，每次写数据都照真的 index.wxml 数一遍屏上有哪几块老的。没开掷骰的一样不少。
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const G = require('../story-gate/kit.js'), S = require('../story-page/screens.js'), H = require('../../helpers/route-playthrough-page.js'), { old, watch, walkAll } = require('./kit.js'), { sleep, X } = G
const make = H.makePage; let seen = []; H.makePage = function () { const p = make.apply(this, arguments); seen.push(watch(p)); return p }
const KNOWN = ['加载中', '空位自带卡']   // 还没定的，写在 docs/delivery/dice-run/old-look.md
const bad = () => seen.flat().filter((r) => r[3].split('、').some((k) => k && !KNOWN.includes(k))).map((r) => r.join(' '))
const run = async (t, o) => { seen = []; return G.start(t, o) }
const gift = (w, dice) => { const p = w.page, was = p.onComplete, said = w.said = []; p.diegetic = (m) => said.push(m); [p.data.nodes, p._routeNodeCatalog].forEach((l) => l.forEach((n) => { n.medalName = '头奖'; n.couponId = 5 })); p.onComplete = function (id, d) { return was.call(this, id, Object.assign({}, d, { newBadges: [{ code: 'A', name: '第一步' }], medalRank: 1 })) } }

for (const style of ['stardust', 'paper', 'survival', 'cyber']) test(style + ' 从开局走到护照：老块一格不露', async (t) => {
  seen = []; const w = await S.visit({ style }, []); t.after(() => w.close()); await S.legs(w, ['start', 'open', 'points', 'map', 'gate', 'read', 'next', 'mid', 'side', 'pet', 'end', 'tale', 'passport']); assert.ok(seen[0].length > 5); assert.deepEqual(bad(), [])
})
test('到站得了勋章、券：各说一句，不出勋章整屏、券彩带；勋章留给护照', async (t) => {
  const w = await run(t, {}); gift(w); w.page.goStop(9001); await w.until(w.can, '题'); await w.give('choice', true); await w.go(); await w.until(() => w.count() === 1, '1/8'); await sleep(100)
  assert.deepEqual(bad(), []); assert.deepEqual(w.said, ['解锁徽章：头奖', '已放入卡券包']); assert.deepEqual(w.page._wonMedals.map((m) => m.name), ['头奖'])
})
test('没开掷骰的：掉落卡、勋章整屏、券彩带、同步那条照旧', () => {
  const p = H.makePage(H.loadPageConfig(), { topicId: 9 }); p.refreshRouteState = () => {}; p.showCoupon('到店出示核销'); clearTimeout(p._burstTimer); clearTimeout(p._couponTimer); assert.equal(p.data.couponToast, true)
  p.setData({ loading: false, bootHold: false, kitReady: true, rewardDrop: { show: true, badges: [] }, medal: { show: true } }); p._handleRouteConflict({ code: 409, errorCode: 'ROUTE_VERSION_CONFLICT', reasonCode: 'ROUTE_VERSION_CONFLICT' }, 'arrive', 1)
  const got = old(p.data); ['掉落卡', '徽章整屏', '彩带', '老横条'].forEach((k) => assert.ok(got.includes(k), k + ' 没了：' + got))
})
test('路线换了版本：自己同步，不闪「正在同步」', async (t) => {
  const w = await run(t, {}); assert.equal(w.page._handleRouteConflict({ code: 409, errorCode: 'ROUTE_VERSION_CONFLICT', reasonCode: 'ROUTE_VERSION_CONFLICT' }, 'arrive', 9001), true); await sleep(60); assert.equal(w.page.data.routeNotice, ''); assert.deepEqual(bad(), [])
})
test('路线没读到：和断网同一条、同一个位置，罗盘那张卡让开；没开掷骰的一个字不变', async (t) => {
  const w = await run(t, {}); w.page._showRouteRetry('路线状态暂未同步'); assert.deepEqual(bad(), [])
  const src = fs.readFileSync(path.join(X, 'pages/play/index.wxml'), 'utf8'), m = /class="play-timebar" wx:if="[^"]*routeNotice[^"]*" style="\{\{([^"]*)\}\}"[^>]*>(.*?)<\/view>/.exec(src), nt = { exports: {} }; new Function('module', fs.readFileSync(path.join(X, 'pages/play/utils/wxs/note-top.wxs'), 'utf8'))(nt)
  const css = (dice) => new Function('dice', 'chrome', 'navMap', 'nt', 'return ' + m[1])(dice, { contentTop: 92, sheetTop: 100 }, false, nt.exports)
  assert.match(css({ on: true, scene: 'story' }), /top:calc\(92px \+ 152rpx\)$/); assert.equal(css({ on: false }), 'top:calc(100px + 8rpx)'); assert.match(m[2], /^<block wx:if="\{\{!dice\.on\}\}">.*<cy-offline-banner wx:else /)
  w.page.goStop(9001); await w.until(w.can, '题'); assert.equal(w.page.data.routeNotice !== '', true); let on = 0; walkAll(w.page.data, (c) => { if (c.includes('play-timebar')) on += 1 }); assert.equal(on, 0, '题开着：盖住题目')
  assert.match(fs.readFileSync(path.join(X, 'pages/play/utils/dice-next.js'), 'utf8'), /!\/重试\/\.test\(d\.routeNotice \|\| ''\)/); assert.equal(src.split('\n').length - 1, 1942)
})
/** 一处样式最后落到哪几个变量上：认页面根上的类，照写的先后和轻重算 */
function vars(file, root, leaf) {
  const src = fs.readFileSync(path.join(X, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''), out = {}, rank = {}
  for (const [, sel, body] of src.matchAll(/([^{}]+)\{([^{}]*)\}/g)) sel.split(',').map((s) => s.trim().split(/\s+/)).forEach((s) => {
    const own = s[s.length - 1] === '.' + leaf, up = s.length === 1 || s.length === 2 && s[0].split('.').filter(Boolean).every((c) => root.includes(c)); if (!own || !up) return
    const w = s.join('').split('.').length; body.split(';').forEach((d) => { const m = /^\s*(--[\w-]+)\s*:\s*(.+?)\s*$/.exec(d); if (m && w >= (rank[m[1]] || 0)) { rank[m[1]] = w; out[m[1]] = m[2] } })
  })
  return out
}
test('结局的「完成」：和「开始任务」那颗主按钮同一套；没开掷骰的不动', () => {
  const F = 'pages/play/play-stage.wxss'
  for (const l of ['stardust', 'paper', 'survival', 'cyber']) for (const p of ['default', 'white']) { const root = ['look-dice', 'look--' + l, 'look-palette--' + p], want = vars(F, root, 'lk-go'); assert.ok(want['--cy-comp-btn-primary-bg']); assert.deepEqual(vars(F, root, 'chfull__done'), want, l + ' ' + p); assert.deepEqual(vars(F, root.slice(1), 'chfull__done'), {}) }
})
test('到站不落彩片；没开掷骰的照旧', async (t) => {
  const w = await run(t, {}); gift(w); w.page.goStop(9001); await w.until(w.can, '题'); await w.give('choice', true); await w.go(); await w.until(() => w.count() === 1, '1/8'); await sleep(100)
  assert.ok(!seen.flat().some((r) => r[3].includes('老彩片')), '落了彩片'); assert.equal(w.page.data.celebrationEvent, '')
  const p = H.makePage(H.loadPageConfig(), { topicId: 9 }); p._triggerCelebration('task-complete'); assert.match(p.data.celebrationEvent, /^task-complete:/)
})
test('活动倒计时、已结束：断网那一条的样子和位置；断网、同步、题开着、掷骰时让开；没开掷骰的一个字不变', async (t) => {
  const w = await run(t, {}), p = w.page, bars = (o) => { let n = 0; p.setData(o); walkAll(p.data, (c) => { if (c.includes('play-timebar')) n += 1 }); return n }; clearInterval(p._endCdT)
  assert.equal(bars({ timeBanner: '距活动结束 90 分钟' }), 1); assert.deepEqual(bad(), [])
  assert.equal(bars({ netOff: true }), 0, '断网那条在'); assert.equal(bars({ netOff: false, routeCopy: true }), 0, '离线那条在'); assert.equal(bars({ routeCopy: false, 'dice.lock': true }), 0, '掷骰的画面上'); assert.equal(bars({ 'dice.lock': false, routeNotice: '路线状态暂未同步，点这里重试' }), 1, '只剩同步那条'); assert.equal(bars({ routeNotice: '' }), 1)
  const src = fs.readFileSync(path.join(X, 'pages/play/index.wxml'), 'utf8'), m = /class="play-timebar" wx:elif="[^"]*timeBanner[^"]*" style="\{\{([^"]*)\}\}">(.*?)<\/view><\/view>/.exec(src), nt = { exports: {} }; new Function('module', fs.readFileSync(path.join(X, 'pages/play/utils/wxs/note-top.wxs'), 'utf8'))(nt)
  const css = (dice) => new Function('dice', 'chrome', 'navMap', 'nt', 'return ' + m[1])(dice, { contentTop: 92, sheetTop: 100 }, false, nt.exports)
  assert.match(css({ on: true, scene: 'story' }), /top:calc\(92px \+ 152rpx\)$/); assert.equal(css({ on: false }), 'top:calc(100px + 8rpx)'); assert.match(m[2], /^<block wx:if="\{\{!dice\.on\}\}">\{\{timeBanner\}\}<\/block>.*<cy-offline-banner message=/)
  p._diceSet({ edge: { top: 100, bottom: 150 } }); assert.ok(p.data.dice.edge.top >= p.data.chrome.contentTop + 120, '字从横条下面开始')
  p.goStop(9001); await w.until(w.can, '题'); assert.equal(bars({}), 0, '题开着')
})
test('倒计时一直在：罗盘那张卡不弹出来压它，读到章底照样有「我到了」', () => {
  const { clear } = require(path.join(X, 'pages/play/utils/dice-next.js')), d = (o, s) => Object.assign({ chapterFull: true, order: 'read', dice: Object.assign({ scene: 'story' }, s) }, o)
  assert.equal(clear(d({})), true); assert.equal(clear(d({ timeBanner: '距活动结束 90 分钟' })), false); assert.equal(clear(d({ timeBanner: '距活动结束 90 分钟' }, { gate: true })), true)
  const src = fs.readFileSync(path.join(X, 'pages/play/index.wxml'), 'utf8'), m = /class="fx-story__compass \{\{\(navMap[\s\S]*?style="\{\{([^"]*)\}\}"/.exec(src), vis = (dice, timeBanner) => new Function('dice', 'timeBanner', 'advancedPlay', 'return ' + m[1])(dice, timeBanner, {})
  assert.equal(vis({ on: true, next: { off: true } }, '距'), ''); assert.equal(vis({ on: true, next: { off: false } }, '距'), 'visibility:hidden'); assert.equal(vis({ on: true, next: { off: true } }, ''), 'visibility:hidden')
})
/** 组件的 JS 单独跑：不排版，只看它发什么 */
function comp(file) {
  const f = path.join(X, file), was = global.Component; let def = null; global.Component = (d) => { def = d }; delete require.cache[require.resolve(f)]; require(f); if (was) global.Component = was; else delete global.Component
  const c = Object.assign({ data: Object.assign({}, def.data), sent: [] }, def.methods), run = (k, ...a) => Object.keys(def.observers || {}).filter((n) => n.split(/,\s*/).includes(k)).forEach((n) => def.observers[n].apply(c, a.length ? a : n.split(/,\s*/).map((x) => c.data[x])))
  Object.keys(def.properties).forEach((k) => { c.data[k] = def.properties[k].value }); c.setData = (p, cb) => { Object.keys(p).forEach((k) => { const at = k.split('.'), last = at.pop(); at.reduce((o, x) => o[x], c.data)[last] = p[k] }); if (cb) cb() }; c.triggerEvent = (n, d) => c.sent.push(d === undefined ? [n] : [n, d]); c.set = (p) => { Object.assign(c.data, p); Object.keys(p).forEach((k) => run(k)) }
  return c
}
const tags = (data) => { const out = []; walkAll(data, () => 0, (t, at) => out.push([t, at])); return out }
test('换个方式开局、等待放行、队伍集合中：换成「更多」那张半屏；没开掷骰的还是原来三屏', async (t) => {
  const w = await run(t, {}), p = w.page, LEAD = { exists: true, status: 1, freeEntry: false, arrived: 2, total: 3, members: [] }; clearInterval(p._leadTimer); p._startLeadPoll = () => {}
  const has = (tag, f) => tags(p.data).some(([n, at]) => n === tag && (!f || f(at)))
  p.setData({ kitReady: true, startModeSheetShow: true, startModeSheetItems: ['扫码到达', '按桌面完成'] }); assert.deepEqual(old(p.data), []); assert.ok(has('list-sheet')); p.onStartModeCancel(); assert.ok(!has('list-sheet'))
  p.setData({ chapterGate: Object.assign({}, p.data.chapterGate, { show: true, held: true, away: false }) }); assert.deepEqual(old(p.data), []); assert.ok(has('lead-sheet', (a) => a.hold === true))
  let gated = 0; walkAll(p.data, (c) => { if (c.includes('chfull') && c.includes('is-gated')) gated += 1 }); assert.equal(gated, 1, '没放行的这一章不能先看见字')
  p.leaveChapterHold(); assert.ok(has('lead-sheet', (a) => a.hold === false)); p.setData({ storyMap: false, chapterGate: { show: false }, lead: LEAD }); assert.deepEqual(old(p.data), []); assert.ok(has('lead-sheet'))
  const q = H.makePage(H.loadPageConfig(), { topicId: 9 }); q.setData({ loading: false, bootHold: false, kitReady: true, chapterFull: true, lead: LEAD, startModeSheetShow: true, chapterGate: { show: true, held: true } }); ['等待放行', '集合屏', '老选单'].forEach((k) => assert.ok(old(q.data).includes(k), k))
})
test('半屏：点一行先收卡再说选了哪个；等人的那张点外面不关，拖下去自己回来，返回键照走', async () => {
  const c = comp('pages/playkit/components/list-sheet/index.js'); c.set({ pick: true, rows: ['扫码到达', '按桌面完成'] }); assert.deepEqual(c.data._rows.map((r) => r.t), ['扫码到达', '按桌面完成'])
  c.onPick({ currentTarget: { dataset: { i: 1 } } }); assert.equal(c.data._out, true); assert.deepEqual(c.sent, []); await sleep(420); assert.deepEqual(c.sent, [['select', { index: 1 }]])
  const s = comp('pages/playkit/components/list-sheet/index.js'); s.set({ stay: true, acts: '我到了,开始行程' }); assert.deepEqual(s.data._acts.map((a) => a.t), ['我到了', '开始行程'])
  s.onClose({ detail: {} }); assert.equal(s.data._out, false); s.onClose({ detail: { drag: true } }); assert.equal(s.data._out, true); await sleep(420); assert.equal(s.data._out, false); s.onClose({ detail: { back: true } }); s.onOk({ currentTarget: { dataset: { t: '我到了' } } }); assert.deepEqual(s.sent, [['back'], ['act', { t: '我到了' }]])
  const l = comp('pages/playkit/components/lead-sheet/index.js'); l.onAct({ detail: { t: '我到了' } }); l.onAct({ detail: { t: '开始行程' } }); l.onMap(); assert.deepEqual(l.sent, [['arrive'], ['start'], ['map']])
})
test('解锁徽章：小收藏落在一条上、盖印，不点一直在；点「继续」缩进背包，「查看收藏」照样带着徽章去', async (t) => {
  const w = await run(t, {}); gift(w); const p = w.page; p.setData({ kitReady: true }); p.goStop(9001); await w.until(w.can, '题'); await w.give('choice', true); await w.go(); await w.until(() => w.count() === 1, '1/8'); await sleep(100)
  assert.equal(p.data.rewardDrop.show, true); assert.deepEqual(old(p.data), []); const bag = tags(p.data).find(([n]) => n === 'proto-bag'); assert.equal(bag[1].drop.text, '解锁徽章：第一步')
  for (const l of ['stardust', 'paper', 'survival', 'cyber']) {
    const c = comp('pages/playkit/components/proto-bag/index.js'); c._attached = true; c.set({ lookClass: 'look-dice look--' + l + ' look-palette--default' }); c.set({ drop: bag[1].drop })
    await sleep(700); const b = c.data.badge; assert.deepEqual([b.on, b.out, b.phase, b.list[0].fam, b.list[0].name, !!b.paper], [true, false, 'marked', l, '第一步', l === 'paper'])
    await sleep(l === 'paper' ? 2500 : 0); assert.ok(c.data.badge, '自己没了'); c.onDropOpen(); c.onDropNext(); assert.deepEqual(c.sent, [['dropopen'], ['dropnext']])
    c.set({ drop: null }); assert.deepEqual([c.data.badge.out, c.data.badge.phase, /scale\(0\.14\)$/.test(c.data.badge.to)], [true, 'tobag', true]); await sleep(720); assert.equal(c.data.badge, null)
  }
  const css = fs.readFileSync(path.join(X, 'pages/playkit/components/proto-bag/index.wxss'), 'utf8'); assert.match(css, /\.pb-drop \.pb-sbtn \{[^}]*height: 88rpx/)
  const went = []; global.wx.navigateTo = (o) => went.push(o.url); p.openRewardCollection(); assert.match(went[0], /badge-wall.*badgeCode=A$/); assert.equal(p.data.rewardDrop.show, false)
})
test('第 N 章完成：四套用自己开场的那种章号，用时和站数照旧，按钮和点哪里都能走；没开掷骰的还是原来那一屏', async () => {
  const END = { number: '01', kicker: '第 1 章完成', title: '最后一夜', next: '登记簿上的四个人', cover: 'c', rows: [{ k: '用时', v: '00:10' }, { k: '站', v: '3/3' }] }, was = global.wx, faces = [{ cover: 'a' }, { cover: 'b' }, { cover: 'z', label: '通关 · 最后一件失物' }]
  global.wx = Object.assign({}, was, { getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844 }) })
  const show = (style, o) => { const c = comp('pages/playkit/components/chapter-flip/index.js'); Object.assign(c.data, { mode: 'gate', endOnly: true, reducedMotion: true, look: Object.assign({ style, palette: 'DEFAULT', gate: '', dice: true }, o), faces, endInfo: END, info: { number: '02', title: '簿子上的名字' } }); c.createSelectorQuery = () => ({ select: () => ({ fields: () => ({ exec() {} }) }) }); c._ctx = {}; c._off = () => { throw new Error('没有画布') }; c._loop = c._scatter = c._assemble = () => {}; c._noCanvas(); return c }
  try {
    for (const [style, art] of [['STARDUST', 'pyr'], ['PAPER', 'gp'], ['SURVIVAL', 'fogView'], ['CYBER', 'boardView']]) {
      const c = show(style); await sleep(20); assert.deepEqual([c.data.endCard, c.data.cap.k, c.data.cap.t, c.data.cap.go, c.data.capIn], [null, '第一章完成', '最后一夜', '去下一站 登记簿上的四个人', true], style); assert.ok(c.data[art], style + ' 没有章号'); assert.deepEqual(c.data.endStats, [{ k: '用时', v: '00:10' }, { k: '站', v: '3/3' }])
      if (art === 'pyr') assert.equal(c.data.pyr.faces[0].img, 'a', '正对的是刚走完的这一章'); if (art === 'gp') assert.equal(c.data.gp.chars.map((x) => x.c).join(''), '第一章'); if (art === 'fogView') assert.equal(c.data.fogView.num, '1')
      c.onTap(); assert.equal(c.data.out, true); await sleep(1000); assert.deepEqual(c.sent, [['continue']], style)
    }
    const plain = show('PAPER', { dice: false }); assert.equal(plain.data.cap, null); assert.deepEqual([plain.data.endCard.kicker, plain.data.endCard.next], ['第 1 章完成', '登记簿上的四个人'])
  } finally { global.wx = was }
  const w = fs.readFileSync(path.join(X, 'pages/playkit/components/chapter-flip/index.wxml'), 'utf8'), cap = w.slice(w.indexOf('class="cf__cap'), w.indexOf('class="cf__copy')); assert.doesNotMatch(cap, /cy-illus|轻点/); assert.match(cap, /class="cf__go" [^>]*catchtap="onTap"/)
})
