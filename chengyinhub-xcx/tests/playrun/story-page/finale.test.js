'use strict'
// 站点带经纬度时（别的用例都没带，路线图一直是跳过的）：最后一掷 → 结局 → 路线图 → 护照，先后不乱
const test = require('node:test'), assert = require('node:assert/strict')
const { open, sleep } = require('./kit.js')

test('最后一掷、结局、路线图、护照，一样不少、先后不乱', async (t) => {
  const w = await open({ rolls: [15, 19, 18], body: (d) => d.nodes.forEach((n, i) => { n.latitude = n.lat = 31.2 + i / 500; n.longitude = n.lng = 121.4 }), ending: { id: 900, name: '尾声', blocks: [{ type: 'text', key: 'z', content: '故事讲完了。' }] } }); t.after(() => w.close())
  await w.enter(); await w.tap('run-duel'); await w.until(() => w.run.start, '开局掷出')
  if (!w.run.start.final) await w.tap('run-duel', 1)
  await w.tap('run-duel'); await w.tap('run-open'); await w.tap('run-points'); await w.until(() => w.run.stat, '分好点'); await w.tap('run-points'); await w.until(() => w.scene === 'story', '进故事')
  const to = async (till) => { let g = 0; while (!till(w.run)) { assert.ok(g++ < 20, '走不到'); if (w.scene === 'ball') { await w.tap('run-ball'); await w.until(() => !w.run.zero.length, '撞满'); await w.until(() => w.scene === 'story', '回故事') } else await w.stop() } await sleep(150) }
  const roll = async (kind) => { w.page.onDiceAct({ detail: { type: 'open-roll', payload: { kind, from: null } } }); await w.until(() => w.scene === 'duel', '掷骰'); await w.tap('run-duel'); await w.until(() => w.run[kind], '掷出'); if (!w.run[kind].final) await w.tap('run-duel', 1); await w.tap('run-duel') }
  await to((r) => r.canRoll === 'mid'); await roll('mid'); await w.until(() => w.scene === 'story', '回故事')
  await to((r) => r.canRoll === 'end'); await roll('end')
  await w.until(() => w.scene === 'ending' || w.scene === 'read', '结局'); if (w.scene === 'ending') await w.tap('story-ending')
  await w.until(() => w.page.data.chapterParas.some((p) => p.text === '故事讲完了。'), '结局照讲')
  w.page.onStoryDone(); await w.until(() => w.scene === 'ending', '最后一屏'); await w.tap('story-ending'); await w.until(() => w.scene === 'passport', '护照')
  const seen = w.log.filter((l) => l.startsWith('view ')).map((l) => l.slice(5).split('/')[0]).filter((s, i, a) => s !== a[i - 1])
  assert.deepEqual(seen.slice(seen.lastIndexOf('duel')), ['duel', 'ending', 'read', 'ending', 'map', 'passport'])
  assert.equal(w.log.filter((l) => l === 'POST /api/play/check/run/roll').length, 2, '掷过的不重掷')
})
