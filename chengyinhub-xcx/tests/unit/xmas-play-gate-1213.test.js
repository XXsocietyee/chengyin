'use strict'
// 业主 2026-12-13:圣诞颂歌先开售,游戏 12.15 00:00(北京时间)才开;买完「开始游戏」去票夹,票夹按钮置灰倒计时,到点自己亮。
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const gate = require('../../utils/xmas-gate.js')
const ROOT = path.join(__dirname, '../..')

test('只认 16 条圣诞路线的主题号(每条隔 100),玩家复制出来的主题不算', () => {
  assert.equal(gate.isCarol(9920001), true)
  assert.equal(gate.isCarol('9921501'), true)
  assert.equal(gate.isCarol(9923002), false)   // 2026-12-13 一份玩家复制落在这段 id 里
  assert.equal(gate.isCarol(9919901), false)
  assert.equal(gate.isCarol(12), false)
})

test('开放时间 = 2026-12-15 00:00 北京时间;倒计时写天 / 小时 / 分', () => {
  const at = (s) => Date.parse(s)
  assert.equal(gate.closed(9920001, at('2026-12-14T23:59:00+08:00')), true)
  assert.equal(gate.closed(9920001, at('2026-12-15T00:00:00+08:00')), false)
  assert.equal(gate.closed(100, at('2026-12-13T12:00:00+08:00')), false)
  assert.equal(gate.countdown(at('2026-12-13T13:30:00+08:00')), '还有 1 天 10 小时')
  assert.equal(gate.countdown(at('2026-12-14T21:15:00+08:00')), '还有 2 小时 45 分')
  assert.equal(gate.countdown(at('2026-12-14T23:58:30+08:00')), '还有 2 分钟')
  assert.equal(gate.countdown(at('2026-12-15T00:00:01+08:00')), '')
})

test('购票揭晓层的「开始游戏」:圣诞颂歌没开放时去票夹,其它照旧进游戏', () => {
  const js = fs.readFileSync(path.join(ROOT, 'pages/topic/index/index.js'), 'utf8')
  assert.match(js, /if \(kind === 'play' && regId && topicId && !xmasGate\.closed\(topicId\)\)/)
})

test('票夹:圣诞票在开放前出灰色「开始游戏」+ 倒计时,点了只提示;到点重排', () => {
  const P = path.join(ROOT, 'subpackageMember/signup/index.js')
  delete require.cache[P]
  global.getApp = () => ({ globalData: {}, getImgUrl: (x) => x })
  global.Page = () => {}
  global.wx = { getStorageSync: () => '' }
  const realNow = Date.now
  Date.now = () => Date.parse('2026-12-13T13:30:00+08:00')
  try {
    const { walletCard } = require(P)
    const card = walletCard({ kind: 'topic', wType: '城市定向', cmsTopic: { id: 9920001 }, usableState: 'USABLE', wUntil: '2027-03-13 13:00:00' })
    assert.equal(card.wGate, true)
    assert.equal(card.wLocked, false)
    assert.equal(card.wTag, '12月15日开始')
    assert.equal(card.wGateText, '还有 1 天 10 小时')
    const other = walletCard({ kind: 'topic', wType: '城市定向', cmsTopic: { id: 42 }, usableState: 'USABLE' })
    assert.equal(other.wGate, false)
  } finally { Date.now = realNow }
  const js = fs.readFileSync(path.join(ROOT, 'subpackageMember/signup/index.js'), 'utf8')
  assert.match(js, /if \(item\.wGate\) \{ toast\(/)
  assert.match(js, /const text = xmasGate\.countdown\(walletNow\(\)\);\s+if \(!text\) \{ this\.rebuildTicketList\(\); return; \}/)   // 1.05 carol-taps A14:按服务端时间
  const wxml = fs.readFileSync(path.join(ROOT, 'subpackageMember/signup/index.wxml'), 'utf8')
  assert.match(wxml, /wl-start--off/)
  assert.match(wxml, /wl-start__cd/)
})
