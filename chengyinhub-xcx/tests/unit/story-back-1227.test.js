'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const rb = require('../../pages/play/utils/wxs/story-back.wxs')
const H = require('../helpers/route-playthrough-page.js')
H.installGlobals()
const config = H.loadPageConfig()
const { createHost } = require('../../pages/playrun/story/host.js')

function resume(look) {
  const p = H.makePage(config, {})
  p._applyLook(look, { enabled: true })
  p.setData({ loading: false, xmasFinale: {}, chapterFull: true, order: 'read', allDone: true, doneCount: 7, total: 7,
    dice: { on: true, ready: true, look: 'stardust', row: 4 } })
  const host = createHost({ set: patch => Object.assign(p.data.dice, patch),
    page: { up() {}, lay() {}, paras: () => [], prior: () => [], chapterId: () => 1, spot: () => null, who: () => null } })
  host.run({ enabled: true, canRoll: 'end', road: { now: 7 } })
  host.view({ scene: 'story' })
  p._diceOwnBack('story')
  return p
}

const xml = fs.readFileSync(path.join(__dirname, '../../pages/play/index.wxml'), 'utf8')
const button = xml.match(/<view class="rd-back [^>]+>/)[0]
const gate = button.match(/wx:if="{{([^}]+)}}"/)[1]
const system = xml.match(/<cy-back-guard show="{{([^}]+)}}" bind:back="openLeaveConfirm"/)[1]
// 主文件由总控接线。未合入时只在内存中追加这一项，合入后直接测页面条件。
const extra = " || !lookOn && dice.on && !carol && chapterFull && !isPreview && !storyMap && !chapterGate.show && !album.show && !heroBox.show && screen !== 'gamePlay' && !routeFly.show && !diceReview && rb.reading(order, chEnter, dice, playKit, advancedPlay, quiz)"
const wired = gate.includes('rb.reading(')
const show = wired ? gate : gate + extra
const calc = (expr, data) => Function('d', 'with (d) { return (' + expr + ') }')(
  new Proxy({ ...data, rb }, { has: () => true }))
const style = data => button.match(/style="([^"]*)"/)[1].replace(/{{([^}]+)}}/g, (_, expr) => calc(expr, data))

test('七站走完还没掷最后一次：默认和显式星尘都只用原返回，点一次先问', () => {
  if (wired) assert.match(xml, /<wxs src="\.\/utils\/wxs\/story-back.wxs" module="rb"/)
  assert.equal(xml.match(/class="rd-back /g).length, 1)
  for (const look of [null, { style: 'STARDUST' }]) {
    const p = resume(look), d = p.data
    assert.match(d.lookClass, /look--stardust/)
    assert.equal(d.lookOn, !!look)
    assert.equal(d.dice.end.state, 'idle')
    assert.equal(!!calc(system, d), true)
    if (!wired) assert.equal(!!calc(gate, d), !!look)
    assert.equal(!!calc(show, d), true)
    assert.match(style(d), /z-index:108/)
    assert.doesNotMatch(style(d), /opacity:0|visibility:hidden|pointer-events:none/)
    p[button.match(/bindtap="([^"]+)"/)[1]]()
    assert.equal(d.leavePop.show, true)
    assert.equal(d.dice.end.state, 'idle')
  }
})

test('缺外观只补正文，过场、题、宠物、护照和其它页面不抢返回，抽屉不穿透', () => {
  const d = resume(null).data
  for (const patch of [{ order: 'dice' }, { chEnter: 'on' }, { isPreview: true }, { carol: true },
    { chapterFull: false }, { storyMap: true }, { screen: 'gamePlay' }, { diceReview: {} },
    ...['chapterGate', 'album', 'heroBox', 'routeFly', 'playKit', 'advancedPlay', 'quiz'].map(k => ({ [k]: { show: true } }))]) {
    assert.equal(!!calc(show, { ...d, ...patch }), false, JSON.stringify(patch))
  }
  for (const patch of [{ on: false }, { lock: true }, { ready: false }, { veil: true }, { fold: 'in' },
    { ownBack: true }, { gone: true }, ...['duel', 'points', 'pet', 'book', 'passport'].map(scene => ({ scene }))]) {
    assert.equal(!!calc(show, { ...d, dice: { ...d.dice, ...patch } }), false, JSON.stringify(patch))
  }
  for (const patch of [{ themeBackpackOpen: true }, { sessionToolsOpen: true }, { startModeSheetShow: true },
    { clueDrawer: { show: true } }, { evidence: { show: true } }]) {
    assert.match(style({ ...d, ...patch }), /opacity:0;pointer-events:none/)
  }
})

test('非定向不取计分，定向未开放只问一次，不影响返回', async () => {
  let calls = 0
  const hud = require('../helpers/play-acts.js').ready('play-hud-overlays')
  const p = resume(null)
  Object.assign(p, hud.methods(async () => { calls++; return { code: 500, errorCode: 'ORIENT_SCORING_DISABLED' } }),
    { _routeState: { sessionId: '1' }, _isPlayAccountCurrent: () => true })
  p.data.mode = 2
  await p.loadSessionStats()
  assert.equal(calls, 0)
  p.data.mode = 1
  await p.loadSessionStats()
  await p.loadSessionStats()
  assert.equal(calls, 1)
  assert.equal(p.data.sessStats, null)
  assert.equal(!!calc(show, p.data), true)
})
