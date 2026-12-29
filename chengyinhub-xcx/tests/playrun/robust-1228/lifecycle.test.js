'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const H = require('../../helpers/route-playthrough-page.js')
const { createSessionClock } = require('../../../utils/play-ui-contract.js')

function story(t) {
  H.installGlobals()
  let begin, end, now = 0
  wx.onAudioInterruptionBegin = f => { begin = f }
  wx.onAudioInterruptionEnd = f => { end = f }
  const p = H.makePage(H.loadPageConfig(), { topicId: 1 })
  p._playOwner = p._playMember()
  global.getCurrentPages = () => [p]
  const audio = require('../../../pages/play/utils/audio-session.js')
  function track(paused) {
    return audio.register({ paused, log: [],
      pause() { this.paused = true; this.log.push('pause') },
      play() { this.paused = false; this.log.push('play') }
    }, { kind: audio.AMBIENT })
  }
  p._themeBgm = track(true)
  p._stationBgm = track(false)
  p._sessionClock = createSessionClock(() => now)
  p._runStarted = true
  p._sessionClock.start()
  t.after(() => {
    audio.unregister(p._stationBgm)
    audio.unregister(p._themeBgm)
    p.onHide()
  })
  return { p, begin, end, elapse(ms) { now += ms } }
}

for (const order of ['前台先到', '通话先结束']) {
  test('音乐播放中来电并切后台，' + order + '，原音轨只在两个条件都满足后续播', t => {
    const { p, begin, end } = story(t)
    const station = p._stationBgm, theme = p._themeBgm
    begin()
    p.onHide()
    if (order === '前台先到') p.onShow()
    else end()
    assert.deepEqual(station.log, ['pause'])
    if (order === '前台先到') end()
    else p.onShow()
    p.onShow()
    assert.deepEqual(station.log, ['pause', 'play'])
    assert.deepEqual(theme.log, [])
  })
}

test('切后台继续计时，主动暂停后再切后台不计时', t => {
  const { p, elapse } = story(t)
  elapse(3000)
  p.onHide()
  elapse(20000)
  p.onShow()
  assert.equal(p._sessionClock.elapsedSeconds(), 23)
  p._userPaused = true
  p._sessionClock.pause()
  p.onHide()
  elapse(20000)
  p.onShow()
  assert.equal(p._sessionClock.elapsedSeconds(), 23)
  assert.ok(p._sessionClock.isPaused())
})
