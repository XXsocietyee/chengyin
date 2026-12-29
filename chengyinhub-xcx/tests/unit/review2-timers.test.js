'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { open } = require('../helpers/net-page')
const fs = require('node:fs')
const read = file => fs.readFileSync(require.resolve('../../pages/play/' + file), 'utf8')

async function activity(t, seconds = 120) {
  let until
  const state = {}
  const w = open({ activityId: '31', body(d) {
    until ??= Date.now() + seconds * 1000
    Object.assign(d, { playUntil: until }, state)
  } })
  t.after(() => w.close())
  await w.wait(3000)
  return { ...w, state }
}

test('进入时已经截止，不再挂空表', async t => {
  const { page } = await activity(t, -1)
  assert.equal(page.data.timeBanner, '')
  assert.ok(!page._endCdT)
})

test('重读进入宽限，之后只读通知不被上一张表覆盖', async t => {
  const { page, state, wait } = await activity(t)
  assert.equal(page.data.timeBanner, '距活动结束 2 分钟')
  Object.assign(state, { playUntil: Date.now() + 180000, playUntilInGrace: true })
  page.loadData(false)
  await wait(3000)
  assert.equal(page.data.timeBanner, '活动已结束 · 本局还可玩 3 分钟')
  page.onHide()
  await wait(1000)
  page.onShow()
  await wait(62000)
  assert.equal(page.data.timeBanner, '活动已结束 · 本局还可玩 2 分钟')
  Object.assign(state, { playable: false, timeNote: '已结束' })
  page.loadData(false)
  await wait(3000)
  assert.equal(page.data.timeBanner, state.timeNote)
  await wait(31000)
  assert.equal(page.data.timeBanner, state.timeNote)
  assert.ok(!page._endCdT)
})

for (const on of [false, true]) test('换章、短暂切后台、回到普通段，掷骰开关 ' + on, async t => {
  const { page: p, wait } = await activity(t)
  Object.assign(p.data, { chapterFull: true, dice: { on }, reducedMotion: false })
  const chapter = (id, odd) => p.setData({ chapter: { id }, chapterParas: [{ kind: 'text', in: true, odd }] }, () => p.measureChapter())
  chapter(1, 0)
  await wait(130)
  assert.ok(!p._oddTimer)
  chapter(2, 1)
  await wait(4320)
  assert.equal(p.data.chapterParas[0].flick, true)
  p.onHide()
  assert.ok(!p._oddTimer)
  assert.equal(p.data.chapterParas[0].flick, false)
  await wait(1000)
  p.onShow()
  await wait(4320)
  assert.equal(p.data.chapterParas[0].flick, true)
  chapter(3, 0)
  await wait(4400)
  assert.ok(!p._oddTimer)
  assert.ok(!p.data.chapterParas[0].flick)
})

for (const [on, carol] of [[false, false], [true, false], [false, true]]) {
  test('正文滚动底栏开关 ' + on + ' / ' + carol, async t => {
    const { page: p, wait } = await activity(t)
    const m = {}
    new Function('module', 'getDate', read('utils/wxs/story-lines.wxs'))(m, () => new Date())
    assert.ok(read('index.wxml').includes('bindscroll="{{slines.scroll}}"'))
    Object.assign(p.data, { chapterFull: true, dice: { on }, carol })
    m.exports.scroll({ instance: { getDataset: () => ({ dice: +on, rm: 1 }) }, detail: { scrollTop: 140, scrollHeight: 8000 } },
      { callMethod: (name, event) => p[name](event) })
    assert.equal(p._storyTop, 140)
    assert.equal(!!p._barT, !on)
    assert.equal(!!p.data.chapStory.barAway, !on)
    await wait(65)
    assert.ok(!p.data.chapStory.barAway)
  })
}
test('宽限的尾数不足半分钟，按服务端时刻撤下，不多显示一轮', async t => {
  const { page, state, wait } = await activity(t)
  Object.assign(state, { playUntil: Date.now() + 35000, playUntilInGrace: true })
  page.loadData(false)
  await wait(34999)
  assert.equal(page.data.timeBanner, '活动已结束 · 本局还可玩 1 分钟')
  await wait(1)
  assert.equal(page.data.timeBanner, '')
  assert.ok(!page._endCdT)
})

test('圣诞线照旧保留无异常段的闪字检查和半分钟刷新', async t => {
  const w = open({ activityId: '31', body(d) {
    d.carol = true
    d.playUntil = Date.now() + 5000
  } })
  t.after(() => w.close())
  await w.wait(3000)
  const p = w.page
  assert.equal(p.data.carol, true)
  p.setData({ chapterFull: true, 'chapterGate.show': false, reducedMotion: false, chapterParas: [{ kind: 'text', odd: 0 }] })
  p.measureChapter()
  await w.wait(150)
  assert.ok(p._oddTimer)
  await w.wait(5000)
  assert.equal(p.data.timeBanner, '距活动结束 1 分钟')
  await w.wait(30000)
  assert.equal(p.data.timeBanner, '')
  assert.ok(p._endCdT)
})
