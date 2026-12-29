'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { open, sleep, X } = require('../story-in/kit.js')

const openBag = require('node:fs').readFileSync(X + '/pages/play/index.wxml', 'utf8').match(/id="storyBag".*?bindtap="(\w+)"/)[1]
const item = { kind: 'ITEM', quantity: 1, id: 'sample', name: '合成物品' }
const marker = { id: item.id, name: '正文标记' }
function body(d) {
  d.nodes[0].roadPickup = marker
  d.nodes[1].pickupItem = marker
  d.chapters[0].blocks.splice(1, 0, { type: 'storyPickup', key: 'sample', storyPickup: true, item: marker })
}

async function visit(t, store) {
  const w = await open({ dice: false, topic: 9, sky: true, rolls: null, body, store })
  t.after(() => { if (!w.page._playDisposed) w.close() })
  await w.enter()
  await w.ready(1)
  await sleep(220)
  const p = w.page, d = p.data, send = w.app.sendRequest
  p.refreshThemeBackpack = w.H.loadPageConfig().refreshThemeBackpack
  let view
  w.app.sendRequest = r => r.url === '/api/play/theme/state'
    ? setImmediate(() => r.success({ code: 200, data: view })) : send(r)
  w.read = async (version, contents, sessionId = '71') => {
    view = { topicId: 9, sessionId, version, contents, status: 'ACTIVE', inventoryEnabled: true }
    await p[openBag]()
    await w.until(() => d.themeBackpackOpen && !p._themeLoading, '背包读完')
    p.closeThemeBackpack()
  }
  w.items = () => d.themeBag.items.map(x => [x.id, x.quantity])
  return w
}

test('普通主题退出重进，迟到的旧背包不能吞物、重复提示或把另一局带进来', async t => {
  const w = await visit(t)
  await w.read(1, [])
  assert.deepEqual(w.items(), [])
  await w.read(2, [item])
  const one = [[item.id, 1]]
  assert.deepEqual(w.items(), one)
  assert.equal(w.page.data.pReward?.t, '获得 ' + item.name)
  assert.ok(!w.page.data.storyCue && !w.page.data.pickupSurprise)
  const store = w.kept()
  w.close()
  const b = await visit(t, store)
  await b.read(2, [item])
  assert.deepEqual(b.items(), one)
  await b.read(1, [])
  assert.deepEqual(b.items(), one, '旧版本抹掉已领取物品')
  await b.read(3, [], '72')
  assert.deepEqual(b.items(), one, '别局的回包覆盖本局')
  await b.read(2, [item])
  assert.deepEqual(b.items(), one)
  assert.ok(!b.page.data.pReward?.t && !b.page.data.storyCue)
  await b.read(3, [])
  await b.read(2, [item])
  assert.deepEqual(b.items(), [], '新版本已消耗的物品不能复活')
})
