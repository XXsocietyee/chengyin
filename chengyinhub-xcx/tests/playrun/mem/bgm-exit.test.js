'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { queryObjects } = require('node:v8')
const H = require('../../helpers/route-playthrough-page.js')

function audio() {
  return {
    play() {}, pause() {}, stop() {},
    onError(fn) { this.retry = fn },
    offError() { this.retry = null },
    destroy() { this.destroyed = true; this.retry = null },
  }
}

function leave(kind, Marker, clock) {
  H.installGlobals()
  global.getApp = () => ({ globalData: {}, getAuthorization: () => '', getUserID: () => 1 })
  const config = H.loadPageConfig()
  const page = H.makePage(config, { topicId: 1 })
  page.marker = new Marker()
  page.data.themeBgmOn = true
  wx.createInnerAudioContext = audio
  if (kind === '主题') {
    page._topicAudioUrl = 'theme.mp3'
    config._startThemeBgm.call(page)
  } else page._syncStationBgm({ audioUrl: 'station.mp3' })
  const ctx = page._themeBgm || page._stationBgm
  assert.equal(typeof ctx.retry, 'function')
  clock.tick(6000)
  assert.ok(ctx.volume > 0)
  page.onUnload()
  return ctx
}

for (const kind of ['主题', '站点']) {
  test(kind + '配乐退页后只留淡出，不经重试回调留住页面', async t => {
    class Marker {}
    t.mock.timers.enable({ apis: ['Date', 'setTimeout', 'setInterval'], now: 10000 })
    const ctx = leave(kind, Marker, t.mock.timers)
    await new Promise(resolve => setImmediate(resolve))
    assert.equal(queryObjects(Marker), 0)
    assert.equal(ctx.retry, null)
    t.mock.timers.tick(799)
    assert.ok(!ctx.destroyed && ctx.volume > 0)
    t.mock.timers.tick(1)
    assert.equal(ctx.volume, 0)
    assert.equal(ctx.destroyed, true)
  })
}

test('配乐淡出后，即使停止抛错仍销毁播放器', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const ctx = audio()
  ctx.volume = 0.2
  ctx.stop = () => { throw new Error('stop') }
  require('../../../pages/play/utils/bgm-fade.js').stopOut(ctx)
  t.mock.timers.tick(800)
  assert.equal(ctx.destroyed, true)
})
