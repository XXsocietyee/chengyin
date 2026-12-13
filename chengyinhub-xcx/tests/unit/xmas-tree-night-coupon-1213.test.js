'use strict'
// 业主 2026-12-13「都做,一起上线」:圣诞颂歌 ① 全国的圣诞树(点亮 / 树下留一句 / 两个结局各多少人)② 结局天黑后(17:30)才能选,
// 21:00 以后多一段「钟敲十二下」③ 平安夜 21:00 全国一起听钟声;新人 1 元券(我的页领取 + 结算页自动填入)。
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const XCX = path.resolve(__dirname, '../..')
const read = (f) => fs.readFileSync(path.join(XCX, f), 'utf8')
global.wx = global.wx || { getStorageSync: () => '', setStorageSync() {} }
const gate = require('../../utils/xmas-gate.js')
const XP = require('../../pages/play/utils/xmas-play.js')

test('时间规则:17:30 前结局不能选并给出还有多久;21 点后算夜里;平安夜 21:00–21:10 敲钟', () => {
  assert.equal(gate.duskLeft(new Date(2026, 11, 20, 16, 0)), '1 小时 30 分')
  assert.equal(gate.duskLeft(new Date(2026, 11, 20, 17, 20)), '10 分钟')
  assert.equal(gate.duskLeft(new Date(2026, 11, 20, 17, 30)), '')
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
  assert.match(wxml, /wx:if="\{\{pulse\.lit \|\| pulse\.same\}\}"/)
  assert.match(wxml, /bindtap="send"/)
  // 收尾页按 componentPlaceholder 引用 playkit 里的这块,不占 pages/play 体积
  const fin = JSON.parse(read('pages/play/components/xmas-finale/index.json'))
  assert.equal(fin.usingComponents['cy-xmas-wish'], '/pages/playkit/components/xmas-wish/index')
  assert.equal(fin.componentPlaceholder['cy-xmas-wish'], 'view')
  assert.match(read('pages/play/components/xmas-finale/index.wxml'), /<cy-xmas-wish id="xmasWish" info="\{\{info\}\}"/)
  assert.match(wxml, /maxlength="40"/)
  assert.match(wxml, /钟敲十二下/)
})

test('结局选择:故事里内嵌和弹层两条路都先过「天黑以后」', () => {
  assert.match(read('pages/play/index.js'), /if \(evt\.action === 'choose' && this\._kit\(\)\.type === 'branch' && this\._xmasDuskBlocked\(\)\) return;/)
  assert.match(read('pages/play/components/advanced-game/index.js'), /host\._xmasDuskBlocked\(\)\) return;\n\s*this\.action\('CHOOSE'/)
  assert.match(read('pages/play/utils/xmas-play.js'), /_xmasDuskBlocked\(\) \{[^\n]*isXmas\(this\._look, d\.topicId\) && gate\.duskBlocked\(toast\)/)
  const said = []
  assert.equal(gate.duskBlocked((m) => said.push(m), new Date(2026, 11, 20, 16, 0)), true)
  assert.equal(said[0], '天黑以后再做这个选择 · 17:30 开放，还有 1 小时 30 分')
  assert.equal(gate.duskBlocked((m) => said.push(m), new Date(2026, 11, 20, 18, 0)), false)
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
  assert.match(profile, /bindtap="claimNewcomer"/)
  assert.match(profile, /bindtap="copyNewcomer"/)
  const topic = read('pages/topic/index/index.js')
  assert.match(topic, /if \(!option\) this\._prefillNewcomer\(\);/)
  assert.match(topic, /cur\.promoCode \|\| cur\.promoApplied \|\| cur\.promoLoading\) return;/)
  assert.match(topic, /url: '\/api\/coupon\/newcomer\/claim'/)
})
