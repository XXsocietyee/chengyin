'use strict'
// review-1221 flow:P1 / P2 剩余项(lead 12-22「fix everything」)。P0-2 / P0-3 见 review-1221-dead-taps.test.js。
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const test = require('node:test')
const ROOT = path.join(__dirname, '../..')
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8')

function withStorage(fn) {
  const store = {}
  const prev = global.wx
  global.wx = { getStorageSync: (k) => store[k], setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)) } }
  try { return fn(store) } finally { global.wx = prev }
}

test('P1-2:游玩页按报名号记已走站数,走完 / 一站未走清掉;票夹读同一个键写「进行中 · 已走 N 站」+「继续游戏」', () => {
  const rp = require(path.join(ROOT, 'pages/play/utils/run-progress.js'))
  withStorage((store) => {
    rp.save('', 3, false); assert.equal(store[rp.KEY], undefined, '没有报名号不记')
    rp.save(41, 2, false); assert.deepEqual(store[rp.KEY], { 41: 2 })
    rp.save(41, 3, false); assert.deepEqual(store[rp.KEY], { 41: 3 })
    rp.save(41, 5, true); assert.deepEqual(store[rp.KEY], {}, '走完清掉,票夹回到「查看记录 / 开始游戏」')
    for (let i = 0; i < 35; i++) rp.save(100 + i, 1, false)
    assert.ok(Object.keys(store[rp.KEY]).length <= 31, '最多留 30 来条')
  })
  const js = read('subpackageMember/signup/index.js')
  assert.equal(rp.KEY, 'cy_run_progress'); assert.match(js, /wx\.getStorageSync\('cy_run_progress'\)/)
  assert.match(js, /wTag: gate \? xmasGate\.OPEN_DAY \+ '开始' : going \? '进行中 · 已走 ' \+ going \+ ' 站' : tag/)
  const play = read('pages/play/index.js')
  assert.match(play, /const doneCount = nodes\.filter\(\(x\) => x\.done\)\.length; if \(!this\.data\.isPreview && this\._isPlayAccountCurrent\(\)\) runProgress\.save\(this\.data\.regId, doneCount, allDone\);/)
  assert.match(play, /this\._resumeTried = true; if \(this\.data\.doneCount > 0 && !this\.data\.allDone && !\(this\.data\.modern && !this\.data\.carol\)\) cyToast\('从第' \+ \(this\.data\.doneCount \+ 1\) \+ '站继续'\);/)
})

test('P1-3 / P1-5 / P1-7 / P2-1 / P2-8:文案照实写(离开不说「这一站」、纪念卡「继续」、走完写「完成」且点暗处不退、统一「开始游戏 / 足迹卡」、勋章不写「本次获得」)', () => {
  const w = read('pages/play/index.wxml')
  assert.match(w, /body="进度已保存，回来后从故事里接着走。"/)
  assert.doesNotMatch(read('pages/playkit/components/chapter-flip/index.wxml'), /再走一条线|保存通关卡/)
  assert.match(w, /class="finmask" catchtouchmove="noop" wx:if="\{\{showFinish\}\}" bindtap="\{\{allDone \? 'noop' : 'closeFinish'\}\}"/)
  assert.match(w, /class="finsheet__cta" wx:if="\{\{!finAll\}\}" bindtap="closeFinish" aria-role="button" aria-label="\{\{allDone \? '完成' : '继续'\}\}"/)
  assert.match(read('pages/topic/index/index.wxml'), /bindtap="startPrepPlay">开始游戏<\/cy-btn>/)
  assert.match(read('pages/playkit/components/finish-medals/index.wxml'), /本局勋章 · \{\{items\.length\}\} 枚/)
})

test('P1-8:没通过的结果屏 —— 局还在说「再试一次」,局已终了不能重开说「返回」,没有局状态 / 通过照旧', () => {
  const { methods } = require(path.join(ROOT, 'pages/play/utils/r5-player-runtime.js'))
  const api = methods()
  const page = { data: { chapterFull: true } }
  const cta = (view, outcome) => api._r5VerdictVoice.call(page, view, outcome).cta
  assert.equal(cta({ status: 'RUNNING' }, 'FAIL'), '再试一次')
  assert.equal(cta({ status: 'FAILED', canRetry: true }, 'FAIL'), '再试一次')
  assert.equal(cta({ status: 'EXPIRED', canRetry: false }, 'FAIL'), '返回')
  assert.equal(cta({ status: 'COMPLETED' }, 'FAIL'), '继续故事', '保底过关:点掉接着回故事')
  assert.equal(cta({}, 'FAIL'), '继续故事', '纯判定主题照旧')
  assert.equal(cta({ status: 'RUNNING' }, 'PASS'), '继续故事')
})

test('P1-9:就地开的玩法开局失败 —— 停骨架,给「重试 / 收起」', () => {
  const ag = read('pages/play/components/advanced-game/index.js')
  assert.equal((ag.match(/this\.triggerEvent\('starterror', \{ error: this\.data\.error \}\)/g) || []).length, 2, '确定拒绝与网络失败两处都告诉页面')
  const w = read('pages/play/index.wxml')
  assert.match(w, /bind:session="onAdvancedSession" bind:starterror="onAdvancedStartError"/)
  assert.match(w, /<cy-skeleton wx:if="\{\{!\(dice\.on && !carol\) && advancedPlay\.inline && advancedPlay\.show && !playKit\.kit && !advancedPlay\.err && [^"]*\}\}"[^>]*\/><view wx:elif="[^"]*" class="finsheet__retry cy-fade-in">\{\{advancedPlay\.err\}\} <text class="finsheet__retry-act" catchtap="retryAdvancedStart"/)
  assert.match(read('pages/play/index.js'), /retryAdvancedStart\(\) \{ this\.setData\(\{ 'advancedPlay\.err': '' \}\); const g = this\.selectComponent\('#advancedGame'\); if \(g\) g\.start\(\); \}/)
})

test('P1-6:本局结局 / 纪念卡 / 勋章页放过一次后,「查看记录」直接到完成面板', () => {
  const play = read('pages/play/index.js')
  assert.match(play, /if \(!\(this\._finSeen && this\._finSeen\(\)\) && ch && Array\.isArray\(ch\.blocks\)/)
  assert.match(play, /      if \(this\._finSeen && this\._finSeen\(\)\) \{ card\(true\); finish\(\); \} else card\(\);/)   // r17f:不显示结局卡,但在面板后面备好(面板有 ‹、返回回结局)
  assert.match(play, /if \(this\._finSeen && this\._finSeen\(\)\) \{ \/\* review-1221 P1-6 回看不重放 \*\/ \} else this\._xmasFinale\(isShopDay\); if \(this\._markFinSeen\) this\._markFinSeen\(\);/)   // z54 Q111c:纪念卡不再串在结局后面
  assert.match(play, /_markFinSeen\(\) \{ if \(this\.data\.allDone\) storyResume\.patch\(this\._runSessionScope\(\), \{ finSeen: 1 \}\); \}/)
})

test('P1-11:远端目录新加的圣诞城点「进入」不再没反应', () => {
  assert.match(read('pages/index/index.js'), /else if \(id\) wx\.navigateTo\(cyLoading\.nav\(\{ url: '\/subpackageJourney\/pages\/xmas\/city\/index\?city=' \+ encodeURIComponent\(id\) \}\)\);/)
})

test('P2-2:¥0 路线写「免费领取」,价格缺省不算免费', () => {
  const m = require(path.join(ROOT, 'pages/topic/utils/topic-motion.js'))
  assert.equal(m.buildHeroCta({ selfPlay: 1, selfPlayPrice: 0 }, { priceText: '¥0' }).text, '免费领取')
  assert.equal(m.buildHeroCta({ selfPlay: 1, selfPlayPrice: '0.00' }, { priceText: '¥0' }).text, '免费领取')
  assert.equal(m.buildHeroCta({ selfPlay: 1 }, {}).text, '立即购买')
  assert.equal(m.buildHeroCta({ selfPlay: 1, selfPlayPrice: 19.9 }, { priceText: '¥19.9' }).text, '¥19.9 立即购买')
  assert.match(read('pages/topic/index/index.wxml'), /buyOpts\[buySel\]\.price === 0 \? '免费领取' : '去结算'/)
})

test('P2-3 / P2-4:纪念卡用时拿不到写「—」、日期取最后一站完成那天、距离与完成面板同源;完成面板写出分支结局', () => {
  const { buildFinale } = require(path.join(ROOT, 'pages/play/utils/chapter-flip-data.js'))
  const at = new Date(2026, 11, 3, 15, 0).getTime()
  const f = buildFinale({ nodes: [{ done: true, doneAt: at - 1000 }, { done: true, doneAt: at }], doneCount: 2, minutes: 0, right: 0, km: 0 })
  const stat = (k) => f.card.stats.find((s) => s.k === k).v
  assert.equal(stat('分钟'), '—'); assert.equal(stat('公里'), '—'); assert.equal(stat('一次答对'), '0', 'B-E5:答对 0 题是真 0')
  assert.match(f.card.kicker, /2026\.12\.03/)
  assert.equal(buildFinale({ nodes: [], minutes: 0.2 }).card.stats.find((s) => s.k === '分钟').v, '1')
  assert.equal(read('pages/playkit/utils/chapter-flip-data.js'), require('../../scripts/gen-shared-copies.js').expectedCopy('pages/playkit/utils/chapter-flip-data.js', 'pages/play/utils/chapter-flip-data.js'), '分包副本同步')
  const play = read('pages/play/index.js')
  assert.doesNotMatch(play, /_openFinale/, 'z54 Q111c:游玩页不再叠纪念卡(buildFinale 保留)')
  assert.match(play, /if \(this\.setData\) this\.setData\(\{ finishEnding: d && d\.title \? \{ title: String\(d\.title\) \} : null \}\);/)
  assert.match(read('pages/play/index.wxml'), /wx:if="\{\{gameModule\.story\.ending \|\| finishEnding\}\}">\s*<text class="finsheet__game-ending-k">本局结局<\/text>\s*<text class="finsheet__game-ending-title">\{\{gameModule\.story\.ending \? gameModule\.story\.ending\.title : finishEnding\.title\}\}<\/text>/)
})

test('P2-6 / P2-7:故事流里「前往下一站」打开小地图;开局距离出发前就说,后面的站被拒不再写「还没到起点」', () => {
  const play = read('pages/play/index.js')
  assert.match(play, /if \(this\.data\.chapterFull && !this\.data\.storyMap && nx\) this\.openStoryMap\(\);/)
  assert.match(play, /title: lowAccuracy \? START_ACCURACY_LOW_TEXT : \(this\._startLocationNeeded\(\) \? '还没到起点' : '还没到这一站'\),/)
  const { buildDepartNotes } = require(path.join(ROOT, 'pages/topic/utils/depart-notes.js'))
  assert.ok(buildDepartNotes({ productType: 1, id: 5 }).includes('需在第 1 站 300 米内开局'))
  assert.ok(!buildDepartNotes({ productType: 2, id: 5 }).includes('需在第 1 站 300 米内开局'), '自由探索没有开局闸')
  assert.ok(!buildDepartNotes({ productType: 1, id: 9920001 }).includes('需在第 1 站 300 米内开局'), '圣诞颂歌不卡开局(play-start.freeStart)')
})

test('P2-12 / P2-13:支付待确认能直接去「我的订单」;票夹找不到要的那张票时说一句', () => {
  assert.match(read('pages/topic/index/index.js'), /cancelText: '查看订单',[\s\S]{0,200}else if \(res && res\.cancel && !that\._unloaded\) wx\.navigateTo\(\{ url: '\/subpackageMember\/order\/order' \}\);/)
  assert.match(read('subpackageMember/signup/index.js'), /if \(want === -1 && state === 'ready' && !this\._arrive\) toast\('票夹里没有这条路线的票'\);/)
})
