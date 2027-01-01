'use strict'
const assert = require('node:assert/strict')
const fs = require('node:fs')
// story-page/mount 的墙钟和 setTimeout 快十倍。同步 setInterval，否则 100ms 的到站检查要等一秒。
const interval = global.setInterval
global.setInterval = (fn, ms, ...args) => interval(fn, ms / 10, ...args)
const { start, sleep, layers, X } = require('../q-stuck/kit')
const { HERE } = require('../story-in/kit')
const xml = fs.readFileSync(X + '/pages/play/index.wxml', 'utf8')
const card = fs.readFileSync(X + '/pages/play/dice-card.wxml', 'utf8')
const tap = card.match(/class="dc-go dc-action"[^>]*catchtap="(\w+)"/)[1]
const back = xml.match(/class="rd-back [^>]*?bindtap="(\w+)"/)[1]
const scroll = new Function('d', 'with(d){return !!(' + xml.match(/class="chfull__scroll [^>]*?scroll-y="{{([^}]+)}}"/)[1] + ')}')
const shield = new Function('d', 'with(d){return !!(' + xml.match(/<view wx:if="{{([^}]+)}}" aria-hidden="true" catchtouchmove="noop" catchtap="noop" style="position:absolute;left:0;right:0;top:0;bottom:0;z-index:3"/)[1] + ')}')
const backVisible = new Function('d', 'rb', 'with(d){return !!(' + xml.match(/class="rd-back [^>]*?wx:if="{{([^}]+)}}"/)[1] + ')}')
const rb = require('../../../pages/play/utils/wxs/story-back.wxs')
const looks = ['cyber', 'paper', 'stardust', 'survival']

async function route(look, desk, width, body) {
  const w = await start({
    cut: true, placed: true, look: { style: look.toUpperCase(), palette: 'DEFAULT' },
    lookClass: 'look--' + look + ' look-dice', kinds: ['choice'],
    hints: [{ type: 'TEXT', text: '测试提示' }],
    wx(api) {
      if (width) {
        const info = api.getWindowInfo()
        api.getWindowInfo = () => ({ ...info, windowWidth: width, windowHeight: 814, screenWidth: width, screenHeight: 814,
          safeArea: { ...info.safeArea, right: width, width, bottom: 814, height: 814 - (info.safeArea?.top || 0) } })
      }
      api.getLocation = o => o.success({ ...HERE, accuracy: 5 })
      api.getSetting = o => o.success({ authSetting: { 'scope.userLocation': true } })
    },
    body(d) {
      if (body) body(d)
      d.runStartMode = desk ? 'DESK' : null
      d.nodes.forEach(n => Object.assign(n, HERE))
      d.chapters.forEach(c => c.blocks.unshift(...Array.from({ length: 10 }, (_, i) => ({
        type: 'text', key: 'long' + i, content: '测试正文'.repeat(10)
      }))))
    }
  })
  const p = w.page, d = p.data
  const { component } = require('../story-page/mount')
  // story-page/mount 对组件固定返回 390 × 844。让角宠的全屏测量与截图视口一致。
  const before = component.before
  if (width) component.before = (name, c) => {
    before?.(name, c)
    if (name !== 'run-pet') return
    const query = c.createSelectorQuery
    c.createSelectorQuery = () => {
      const q = query(), exec = q.exec
      q.exec = cb => exec(rows => {
        if (rows[0]?.width) Object.assign(rows[0], { width, height: 814, right: width, bottom: 814 })
        cb?.(rows)
      })
      return q
    }
  }
  const tx = component(X + '/pages/play/components/look-transition/index', {
    kind: require('../../../pages/play/utils/theme-look').resolveTransition({ style: look.toUpperCase() }),
    reducedMotion: false
  })
  tx.up()
  const find = p.selectComponent, close = w.close
  p.selectComponent = id => id === '#lookTx' ? tx : find(id)
  w.close = () => { component.before = before; tx.gone(); close() }
  w.tapCard = () => p[tap]({ type: 'tap', currentTarget: { dataset: { ch: d.chapter.id, nodeid: d.nextNode.nodeId } } })
  // 借用开局脚本的点击，只检查门已收起，不让辅助脚本直接改 show。
  w.clear = () => assert.ok(!d.chapterGate.show && !d.storyIntro.show)
  w.check = async () => {
    assert.equal(p._deskStart(), desk)
    assert.equal(d.dice.look, look)
    assert.equal(w.scene, 'story')
    assert.ok(layers(w).includes('故事') && scroll(d) && !tx.data.phase)
    const blocked = ['lock', 'veil', 'quiet', 'slip', 'rise', 'shade', 'gone', 'ownBack', 'going'].filter(k => d.dice[k])
    assert.deepEqual(blocked, [])
    assert.ok(!d.diceReview && !w.stage.c.data.still && !d.sheet.show && !d.storyIntro.show)
    assert.ok(!d.showFinish && !d.showJournal && !d.roleCard.show && !d.sceneCurrent)
    const stage = w.stage.c.data.d
    for (const part of ['run-duel', 'run-points', 'run-ball', 'run-pet-mode', 'run-map', 'run-passport', 'q-shell']) {
      assert.ok(!stage[part], '残留 ' + part)
    }
    assert.ok(!d.quiz.show && !d.quiz.lock && !d.quiz.veil && !d.quiz.fold && !p._quizNow)
    assert.ok(!d.storyMap && !d.themeBackpackOpen && !d.chapterGate.show && !d.routeFly.show && !d.leavePop.show)
    assert.ok(!d.helpPanel.busy && !d.helpPanel.show && !d.playKit.show && !d.advancedPlay.show && !w.shell?.data.on)
    assert.ok(!w.game.data.acting && !p._arrivalWriteInFlight && !p._chapterContinuing)
    assert.ok(backVisible(d, rb) && d.dice.fold !== 'in' && !d.dice.backFx?.includes('pointer-events:none'))
    assert.ok(!d.sessionToolsOpen && !d.startModeSheetShow && !d.clueDrawer.show && !d.evidence.show)
    assert.ok(!d.chapterPick.show && d.total > 0)
    p.onPassPill()
    assert.ok(d.chapterPick.show)
    p.closeChapterPick()
    assert.ok(!d.chapterPick.show)
    p[back]()
    assert.ok(d.leavePop.show)
    p.closeLeaveConfirm()
    await w.until(() => !d.leavePop.keep, '返回确认退场卸载')
    assert.ok(!d.leavePop.show && !d.leavePop.closing)
    const y = w.box.top
    w.box.swipe(y > 40 ? -40 : 40)
    assert.notEqual(w.box.top, y)
  }
  w.station = async n => {
    if (p._chapterTrailNext) { p.onStoryDone(); await w.until(() => !p._chapterTrailNext, '下一章'); await w.door() }
    await w.until(() => d.nextNode?.nodeId === 9000 + n && d.dice.seat?.see && w.scene === 'story' && !d.chapterGate.show && !d.chEnter && !tx.data.phase, '第' + n + '站')
    await sleep(160)
    await w.check()
    assert.ok(d.dice.cards[d.nextNode.nodeId].place)
    w.box.swipe(w.box.most())
  }
  w.solve = async n => {
    w.tapCard()
    await w.until(() => w.ph === 'play', '进题')
    if (n === 3) {
      await w.until(() => w.shell.data.data.hintOn, '提示入口')
      w.shell.onHint()
      await w.until(() => w.shell._m.view().msg === '测试提示', '提示显示')
    }
    await w.give('choice', true)
    await w.go()
    await w.until(() => w.done.has(n) && d.nodes[n - 1].done, '保存第' + n + '站')
    await sleep(180)
  }
  try {
    await w.opening()
    await w.door()
    for (let n = 1; n <= 3; n++) {
      await w.station(n)
      await w.solve(n)
    }
    await w.station(4)
    assert.deepEqual([...w.done], [1, 2, 3])
    return w
  } catch (e) { w.close(); throw e }
}
module.exports = { route, looks, sleep, scroll, shield }
