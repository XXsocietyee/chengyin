'use strict'
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { open } = require('../helpers/net-page.js')
const fs = require('node:fs')
const src = path => fs.readFileSync(require.resolve('../../pages/play/' + path), 'utf8')

function watch(t, options) {
  const w = open(options), p = w.page, set = p.setData
  t.after(() => w.close())
  w.sent = []
  p.setData = function (patch, cb) { w.sent.push(patch); set.call(this, patch, cb) }
  return w
}

test('开活动读取服务端截止时刻，半分钟同字不发，整分更新，过点撤下并停表', async t => {
  const w = watch(t, { activityId: '31', body(d) { d.playUntil = Date.now() + 120000 } })
  await w.wait(3000)
  assert.equal(w.page.data.timeBanner, '距活动结束 2 分钟')
  w.sent.length = 0
  const banners = () => w.sent.filter(x => 'timeBanner' in x).map(x => x.timeBanner)
  await w.wait(30000)
  assert.deepEqual(banners(), [])
  await w.wait(60000)
  assert.deepEqual(banners(), ['距活动结束 1 分钟'])
  await w.wait(60000)
  assert.deepEqual(banners(), ['距活动结束 1 分钟', ''])
  assert.ok(!w.page._endCdT)
})

async function story(t) {
  const w = watch(t, {})
  await w.wait(3000)
  const p = w.page
  Object.assign(p.data, { chapterFull: true, chapter: { id: 1 }, chapterParas: [{ kind: 'text', in: true }],
    dice: { on: true }, reducedMotion: false, lookClass: 'look--stardust' })
  w.sent.length = 0
  return w
}

test('普通段不启动闪字检查，带档段仍在 4200 毫秒闪 90 毫秒', async t => {
  const w = await story(t), p = w.page
  p.measureChapter()
  await w.wait(125)
  assert.ok(!p._oddTimer)
  p.data.chapterParas[0].odd = 1
  p.measureChapter()
  await w.wait(4319)
  assert.ok(!p.data.chapterParas[0].flick)
  await w.wait(1)
  assert.ok(p.data.chapterParas[0].flick)
  await w.wait(90)
  assert.equal(p.data.chapterParas[0].flick, false)
})

test('掷骰长正文按真实滚动绑定滑停，不改短故事的底栏', async t => {
  const w = await story(t), p = w.page
  assert.match(src('index.wxml'), /bindscroll="{{slines.scroll}}"/)
  const m = {}
  new Function('module', 'getDate', src('utils/wxs/story-lines.wxs'))(m, () => new Date())
  for (const top of [100, 300, 500]) {
    m.exports.scroll({ instance: { getDataset: () => ({ dice: 1, rm: 1 }) }, detail: { scrollTop: top, scrollHeight: 8000 } },
      { callMethod: (key, e) => p[key](e) })
    await w.wait(90)
  }
  assert.equal(p._storyTop, 500)
  assert.deepEqual(w.sent.filter(x => 'chapStory.barAway' in x), [])
})
