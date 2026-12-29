'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { start, sleep, X } = require('../q-stuck/kit.js')

test('正文点背包先展开，慢读期间不重发同一包，新回执仍更新物品和按钮', async t => {
  const w = await start({ cut: true, body(d) {
    if (d.routeState.sessionId === '71') d.routeState.sessionId = String(w.run.sessionId)
  } })
  t.after(() => w.close())
  await w.opening()
  await w.door()
  const p = w.page, d = p.data
  assert.ok(d.bagRunOn && d.chapterFull && d.kitReady)
  const source = fs.readFileSync(X + '/pages/play/index.wxml', 'utf8')
  const tap = /id="storyBag".*?bindtap="(\w+)"/.exec(source)[1]
  assert.match(fs.readFileSync(X + '/pages/play/theme-backpack.wxml', 'utf8'), /<proto-bag .*bag="{{themeBag}}".*show="{{themeBackpackOpen &&/)
  // 台子默认关掉了个人背包的读取。恢复页面方法，只有网络在这里接住。
  p.refreshThemeBackpack = w.H.loadPageConfig().refreshThemeBackpack
  const send = w.app.sendRequest, reads = []
  w.app.sendRequest = r => r.url === '/api/play/theme/state' ? reads.push(r) : send(r)
  const answer = (version, contents) => reads.at(-1).success({ code: 200, data: {
    sessionId: String(w.run.sessionId), scope: 'PLAYER', version, status: 'ACTIVE', inventoryEnabled: true, contents
  } })
  const first = p.refreshThemeBackpack()
  await w.until(() => reads.length === 1, '第一次读取')
  answer(100, [])
  await first
  const patches = [], set = p.setData
  p.setData = function (patch, cb) { patches.push(patch); return set.call(this, patch, cb) }
  const pending = p[tap]()
  assert.ok(d.themeBackpackOpen)
  await sleep(40)
  assert.equal(reads.length, 2)
  assert.equal(patches.filter(x => x.themeBag).length, 0, '慢读期间不重传原样的整包')
  answer(101, [{ kind: 'ITEM', id: 'sample', name: '样品', quantity: 1 }])
  await pending
  assert.ok(d.themeBag.items.some(i => i.id === 'sample'))
  assert.equal(d.themeBag.version, 101)
  assert.equal(patches.filter(x => x.themeBag).length, 1)
  assert.equal(patches.filter(x => 'zeroHpView' in x).length, 0)
  assert.equal(patches.filter(x => 'playerOperationRows' in x).length, 0)
})
