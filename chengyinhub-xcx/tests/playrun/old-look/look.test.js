'use strict'
// 开了掷骰的主题，老块一格都不露：真页面、真题壳，每次写数据都照真的 index.wxml 数一遍屏上有哪几块老的。没开掷骰的一样不少。
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const G = require('../story-gate/kit.js'), S = require('../story-page/screens.js'), H = require('../../helpers/route-playthrough-page.js'), { old, watch, walkAll } = require('./kit.js'), { sleep, X } = G
const make = H.makePage; let seen = []; H.makePage = function () { const p = make.apply(this, arguments); seen.push(watch(p)); return p }
const KNOWN = ['加载中', '掉落卡', '空位自带卡']   // 还没定的，写在 docs/delivery/dice-run/old-look.md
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
  const src = fs.readFileSync(path.join(X, 'pages/play/index.wxml'), 'utf8'), m = /class="fx-story__compass [^>]*? style="\{\{([^"]*)\}\}"/.exec(src), vis = (dice, timeBanner) => new Function('dice', 'timeBanner', 'advancedPlay', 'return ' + m[1])(dice, timeBanner, {})
  assert.equal(vis({ on: true, next: { off: true } }, '距'), ''); assert.equal(vis({ on: true, next: { off: false } }, '距'), 'visibility:hidden'); assert.equal(vis({ on: true, next: { off: true } }, ''), 'visibility:hidden')
})
