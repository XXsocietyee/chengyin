'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { looks, open, screens, show, targets } = require('./layout')

function check(boxes, screen, bad) {
  for (const b of boxes) if (b.width < 44 || b.height < 44 || !b.hit || b.overflow || b.x < 0 ||
    b.right > screen[0] || b.y < 0 || b.bottom > screen[1]) bad.push([screen, b])
}

test('角色资料和对话里的返回、播放、标题、看对话可点且不裁字', async t => {
  const p = await open(t), bad = []
  for (const screen of screens) for (const look of looks) for (const log of [false, true]) {
    const card = { name: '小林', met: true, voice: 'audio', show: true, in: true, log, face: { initial: '林' },
      bioClues: ['喜欢收集旧书和明信片'], conversations: [{ items: [{ text: '你好' }] }] }
    await show(p, screen, 'pages/play/cast-play', { cast: { on: true, card }, chrome: { actionTop: 24 } },
      log ? 'log' : 'cast', look)
    const hits = await targets(p, log ? '.cast-back,.cast-title' : '.cast-back,.ccard__play,.cast-action')
    assert.equal(hits.length, log ? 2 : 3)
    check(hits, screen, bad)
  }
  assert.deepEqual(bad.slice(0, 4), [])
})

test('普通和掷骰背包的页签、关闭热区可点，保留颂歌原尺寸', async t => {
  const p = await open(t), bad = []
  for (const screen of screens) for (const look of looks) for (const mode of ['plain', 'dice', 'carol']) {
    const tabs = require('../../../pages/play/utils/theme-backpack').bagTabsFor([], { isCarol: mode === 'carol', cast: { on: true, cards: [{}] } })
    await show(p, screen, 'pages/playkit/components/proto-bag/index', { sheetOn: true, reducedMotion: true,
      diceCls: mode === 'dice' ? ' is-dice look-dice pb--' + look : '', carol: mode === 'carol', tabs, tabIndex: 1 }, mode, look)
    const boxes = await targets(p, '.pb-tab')
    assert.equal(boxes.length, tabs.length)
    const close = await p.locator('.pb-x').evaluate(n => parseFloat(getComputedStyle(n, '::before').width))
    if (mode === 'carol') {
      assert.ok(Math.abs(close - 88 * screen[0] / 750) < 1)
      continue
    }
    if (close < 44) bad.push([screen, close])
    check(boxes, screen, bad)
    for (let i = 1; i < boxes.length; i++) assert.ok(boxes[i].x >= boxes[i - 1].right)
  }
  assert.deepEqual(bad.slice(0, 3), [])
})

test('票夹上我的队伍和开始游戏可点，大字号不截字', async t => {
  const p = await open(t), bad = []
  for (const screen of screens) {
    await show(p, screen, 'subpackageMember/signup/index', { navTop: 60, walletState: 'ready', currentSwiperTicket: 0,
      ticketList: [{ wTitle: '练习票', wSub: '练习场', wKey: 'demo', wGo: '开始游戏' }], currentTeam: { title: '一队', joinedCount: 2, maxMembers: 4 } }, 'wallet')
    const hits = await targets(p, '.wl-start,.team-entry')
    assert.equal(hits.length, 2)
    check(hits, screen, bad)
  }
  assert.deepEqual(bad.slice(0, 3), [])
})
