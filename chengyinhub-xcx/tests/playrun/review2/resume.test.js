'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const fs = require('node:fs')
// 可用 REVIEW_OLD_XCX 指向上版小程序目录。两版共用 DICE_CONTRACT 的同一台模拟服务器。
const prior = path.resolve(process.env.REVIEW_OLD_XCX || path.join(__dirname, '../../..'), 'tests/playrun')
const old = require(path.join(prior, 'story-page/screens'))
const current = require('../story-page/screens')
const { bag } = require('../bag/off')
const state = w => structuredClone(w.call('GET', '/api/play/check/run/state', { topicId: 1 }).data)
const start = ['open', 'points', 'map', 'gate', 'read']

async function upgrade(t, w) {
  const before = state(w)
  const options = { style: 'paper', user: w.user, done: new Set(w.done), store: structuredClone(w.kept()), rolls: null, body: w.o.body }
  w.close()
  const n = await current.visit(options, [])
  t.after(() => n.close())
  await n.until(() => n.run?.sessionId === before.sessionId && n.scene !== 'boot', '同一局')
  t.after(() => {
    assert.deepEqual(n.log.filter(row => row.startsWith('POST /api/play/check/run/')), [])
    assert.deepEqual(state(n), before)
  })
  return n
}

test('第一站领物、第二站答错后重进，进度、背包、扣心和角色对话保留', async t => {
  const body = d => {
    d.routeState.playerProfile = { name: '乙' }
    d.castConfig = { enabled: true, cast: [{ id: 'c_a', name: '甲' }] }
    d.chapters[0].blocks.splice(1, 0, { type: 'line', key: 'l1', speaker: 'c_a', content: '合成对白' })
  }
  const w = await old.visit({ style: 'paper', body }, [])
  t.after(() => { if (!w.page._playDisposed) w.close() })
  const observer = w.page.createIntersectionObserver
  w.page.createIntersectionObserver = opts => {
    const eye = observer(opts)
    const observe = eye.observe
    eye.observe = (selector, fn) => {
      if (selector === '.chfull__para') fn({ id: 'chapter-block-0', intersectionRatio: 1 })
      else observe.call(eye, selector, fn)
    }
    return eye
  }
  await old.legs(w, start)
  assert.equal(w.page._castDialogueLog.length, 1)
  const hp = state(w).stat.hp
  w.call('GET', '/dev/stop', { topicId: 1, stop: 1, kind: 'choice', clean: 1 })
  w.done.add(1)
  w.call('GET', '/dev/wrong', { topicId: 1, stop: 2, kind: 'choice' })
  w.page.loadData()
  await w.until(() => w.run.stat.hp === hp - 1 && w.page.data.nextNode?.nodeId === 9002, '扣心后')
  const items = bag(w.page).items
  assert.ok(items.length)
  assert.equal(w.page._castDialogueLog.length, 1)
  assert.ok(Object.keys(w.kept()).some(k => k.startsWith('cast-dlg:')))
  const n = await upgrade(t, w)
  await n.until(() => n.scene === 'story' && n.page.data.chapterParas.length, '续读')
  assert.equal(n.page.data.nextNode.nodeId, 9002)
  assert.equal(n.run.stat.hp, hp - 1)
  assert.equal(n.run.tally.wrong, 1)
  n.page.openThemeBackpack()
  assert.deepEqual(bag(n.page).items, items)
  const card = n.page.data.cast.cards.find(c => c.met)
  assert.equal(card.displayName, '甲')
  const xml = fs.readFileSync(path.resolve(__dirname, '../../../pages/play/theme-backpack.wxml'), 'utf8')
  const handler = xml.match(/wx:for="{{cast.cards}}"[^>]*bindtap="(\w+)"/)[1]
  n.page[handler]({ currentTarget: { dataset: { id: card.id } } })
  assert.equal(n.page.data.cast.card.conversations.length, 1)
  assert.match(JSON.stringify(n.page.data.cast.card.conversations), /合成对白/)
})

test('旧局走到护照后更新，重进仍是同一本且不重发奖励', async t => {
  const w = await old.visit({ style: 'paper' }, [])
  t.after(() => { if (!w.page._playDisposed) w.close() })
  await old.legs(w, [...start, 'mid', 'end', 'tale'])
  await w.until(() => w.scene === 'passport', '旧版护照')
  const serial = w.stage.c.data.d['run-passport'].trips[0].serial
  assert.ok(serial)
  const n = await upgrade(t, w)
  await n.until(() => ['ending', 'passport'].includes(n.scene), '重进已完成局')
  if (n.scene === 'ending') await n.tap('story-ending')
  await n.until(() => n.scene === 'passport', '新版护照')
  assert.equal(n.stage.c.data.d['run-passport'].trips[0].serial, serial)
})
