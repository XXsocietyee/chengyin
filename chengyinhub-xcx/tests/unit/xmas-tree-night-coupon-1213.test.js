'use strict'
// 业主 2026-12-13「都做,一起上线」:圣诞颂歌 ① 全国的圣诞树(点亮 / 树下留一句 / 两个结局各多少人,完成时弹窗)
// ② 21:00 以后多一段「钟敲十二下」③ 平安夜 21:00 全国一起听钟声;新用户首次试玩优惠(我的页领取 + 结算页自动填入)。
// 审阅后:结局不按时间锁(活动在白天也走),选城页不加读数,收尾页本身一屏不滚动。
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const XCX = path.resolve(__dirname, '../..')
const read = (f) => fs.readFileSync(path.join(XCX, f), 'utf8')
global.wx = global.wx || { getStorageSync: () => '', setStorageSync() {} }
const gate = require('../../utils/xmas-gate.js')
const XP = require('../../pages/play/utils/xmas-play.js')

test('时间规则:21 点后算夜里;平安夜 21:00–21:10 敲钟;结局不按时间锁', () => {
  assert.equal(gate.duskLeft, undefined)
  assert.equal(gate.isNight(new Date(2026, 11, 20, 20, 59)), false)
  assert.equal(gate.isNight(new Date(2026, 11, 20, 21, 0)), true)
  assert.equal(gate.bellTime(new Date(2026, 11, 24, 21, 0)), true)
  assert.equal(gate.bellTime(new Date(2026, 11, 24, 21, 10)), false)
  assert.equal(gate.bellTime(new Date(2026, 11, 25, 21, 3)), false)
  assert.equal(gate.cityName('810000'), '香港')
  assert.equal(gate.cityName('999999'), '')
})

test('收尾数据带上这一局、结局方向与夜里那一段', () => {
  const page = (code) => ({ data: { topicId: '9920001', topicName: '圣诞颂歌', nodes: [] }, _routeState: { sessionId: 77 }, _lifeEndingMeta: { title: '结局一 · 2027 年的圣诞节', code } })
  const day = XP.finaleModel(page('XMAS_FUTURE'), new Date(2026, 11, 20, 18, 0))
  assert.equal(day.routeSessionId, '77')
  assert.equal(day.endingKey, 'future')
  assert.equal(day.night, false)
  const night = XP.finaleModel(page('XMAS_PAST'), new Date(2026, 11, 20, 21, 30))
  assert.equal(night.endingKey, 'past')
  assert.equal(night.night, true)
  assert.equal(XP.finaleModel(page(''), new Date()).endingKey, '')
})

test('收尾页读数:城市数只算点亮过的,同选比例按结局方向;没有数就不出这一行', () => {
  const js = read('pages/playkit/components/xmas-wish/index.js')
  const src = js.match(/const CHOSE = \{[^\n]*\};/)[0] + '\n' + js.match(/function pulseView\(d, endingKey\) \{[\s\S]*?\n\}\n/)[0]
  const pulseView = new Function(src + '; return pulseView')()
  const v = pulseView({ trees: 1284, cities: [{ cityCode: '310100', lit: 900 }, { cityCode: '810000', lit: 384 }, { cityCode: '110100', lit: 0 }], future: 63, past: 37 }, 'future')
  assert.equal(v.lit, '全国 2 座城市 · 已点亮 1,284 棵树')
  assert.equal(v.same, '全国 63% 的人和你一样，跟了未来之灵')
  assert.equal(pulseView({ trees: 0, cities: [], future: 0, past: 0 }, 'past').lit, '')
  assert.equal(pulseView({ trees: 5, cities: [], future: 0, past: 0 }, 'past').same, '')
  const wxml = read('pages/playkit/components/xmas-wish/index.wxml')
  assert.match(wxml, /wx:if="\{\{!pulseFailed && \(pulse\.lit \|\| pulse\.same\)\}\}"/)
  // 完成时弹窗(proto-sheet)里放 playkit 的这块,收尾组件与它同在 playkit,不占 pages/play 体积;收尾页本身不加东西
  const fin = JSON.parse(read('pages/playkit/components/xmas-finale/index.json'))
  assert.equal(fin.usingComponents['cy-xmas-wish'], '/pages/playkit/components/xmas-wish/index')
  assert.equal((fin.componentPlaceholder || {})['cy-xmas-wish'], undefined)   // 收尾组件本身已在 playkit,同包直接引用;同包占位会被跨包占位门禁判红(z52b)
  // 12-14 第五版:「树下留一句」挪到结尾三页之后(carol-end 留一句),这块只在 21:00 以后走完时弹「钟敲十二下」
  assert.match(read('pages/playkit/components/xmas-finale/index.wxml'), /<cy-xmas-wish wx:if="\{\{stage === 'done' && info\.night\}\}" id="xmasWish"/)
  assert.match(wxml, /^<proto-sheet wx:if="\{\{show\}\}"[^>]*kicker="钟敲十二下"[^>]*bind:close="close">/)
  assert.match(read('pages/playkit/components/xmas-wish/index.js'), /attached\(\) \{ this\._pulse\(\); this\._t = setTimeout\(\(\) => this\.setData\(\{ show: true \}\)/)
  assert.doesNotMatch(wxml, /catchtap="send"/)
  assert.match(read('pages/playkit/components/carol-end/index.wxml'), /maxlength="40"/)
})

test('结局不按时间锁:选项照常提交,游玩页与弹层组件里都没有时间闸', () => {
  assert.doesNotMatch(read('pages/play/index.js'), /_xmasDuskBlocked/)
  assert.doesNotMatch(read('pages/play/components/advanced-game/index.js'), /_xmasDuskBlocked/)
  assert.doesNotMatch(read('pages/play/utils/xmas-play.js'), /_xmasDuskBlocked/)
  assert.doesNotMatch(read('subpackageJourney/pages/xmas/index.js'), /xmas-card\/pulse/, '选城页不加全国读数')
})

test('点亮:同一局同一棵树本页只报一次;平安夜钟声一年一次、关了背景音乐只出字', () => {
  const calls = []
  global.getApp = () => ({ sendRequest: (o) => calls.push(o) })
  const m = XP.methods()
  const page = Object.assign({ data: {}, _routeState: { sessionId: 9 } }, m)
  page._xmasLight([{ nodeId: 1, done: true }, { nodeId: 2, done: false }])
  page._xmasLight([{ nodeId: 1, done: true }, { nodeId: 2, done: true }])
  assert.deepEqual(calls.map((c) => [c.url, c.data.nodeId]), [['/api/xmas-card/light', 1], ['/api/xmas-card/light', 2]])
  const store = {}, played = [], said = []
  global.wx = { getStorageSync: (k) => store[k], setStorageSync: (k, v) => { store[k] = v }, createInnerAudioContext: () => ({ onEnded() {}, onError() {}, play() { played.push(this.src) } }) }
  gate.bell((t) => said.push(t), true, new Date(2026, 11, 24, 21, 2))
  gate.bell((t) => said.push(t), true, new Date(2026, 11, 24, 21, 5))
  assert.equal(said.length, 1)
  assert.deepEqual(played, [gate.BELL_URL])
  delete store.cy_xmas_bell_day
  gate.bell((t) => said.push(t), false, new Date(2026, 11, 24, 21, 6))
  assert.equal(said.length, 2)
  assert.equal(played.length, 1, '关了背景音乐只出字')
})

test('新人 1 元券:我的页领取 / 复制,结算页自动填入但不覆盖玩家自己输的码', () => {
  const profile = read('subpackageMember/components/cy/profile/index.wxml')
  assert.match(profile, /newcomer\.state === 'eligible' \|\| newcomer\.state === 'claimed'/)
  assert.match(profile, />新用户首次试玩优惠</)
  assert.match(profile, /bindtap="claimNewcomer"/)
  assert.match(profile, /bindtap="copyNewcomer"/)
  const topic = read('pages/topic/index/index.js')
  assert.match(topic, /if \(!option\) this\._prefillNewcomer\(\);/)
  assert.match(topic, /if \(!code \|\| cur\.promoCode \|\| cur\.promoApplied \|\| this\._selfPlaySubmitting/)   // 1.05 carol-taps A3/A8:另见 carol-taps-1217-a-fixes
  assert.match(topic, /url: '\/api\/coupon\/newcomer\/claim'/)
})

test('收尾开场卡 = 业主 Figma 7 号图(花环 / Merry Christmas / 礼物),不再是红底剪纸球;深蓝底', () => {
  const wxml = read('pages/playkit/components/xmas-finale/index.wxml'), js = read('pages/playkit/components/xmas-finale/index.js'), css = read('pages/playkit/components/xmas-finale/index.wxss')
  assert.match(wxml, /class="xcc__g [^"]*" src="\{\{art\}\}garland\.png"/)
  assert.match(wxml, /src="\{\{art\}\}word\.svg"/)
  assert.match(wxml, /src="\{\{art\}\}gifts\.png"/)
  assert.doesNotMatch(wxml + js, /xbau__big|bauble/)
  assert.match(js, /art: XE\.asset\('card-'\)/)
  assert.match(css, /\.xbau \{[^}]*background: var\(--xm-navy\)/)
  assert.doesNotMatch(css, /--xm-red/)
})

test('全国读数请求带登录态:/api/xmas-card/pulse 在生产不是匿名接口(无 token 回 401)', () => {
  assert.doesNotMatch(read('pages/playkit/components/xmas-wish/index.js'), /auth:/)
})
