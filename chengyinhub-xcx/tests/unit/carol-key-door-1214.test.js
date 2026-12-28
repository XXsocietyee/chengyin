'use strict'
/* 钥匙只开门。兼容旧服务端的 keyEnd 和 open / pass 记录，正文与结算沿用已选结局。 */
const assert = require('node:assert/strict')
const test = require('node:test')
const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.resolve(__dirname, '../..')
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8')
global.getApp = () => ({ globalData: {} })
const XP = require('../helpers/play-acts.js').ready('xmas-play')
const C = require('../../pages/playkit/utils/carol-items.js')

const LEGACY = { title: '旧版正文' }
const GHOST = [{ kind: 'text', text: '圣诞节的早上，万斯从床上跳起来。' }]

test('没拾到钥匙时原样读结局，不显示开门操作', () => {
  assert.equal(XP.doorParas(GHOST, null), GHOST)
  assert.equal(XP.doorParas(GHOST, { door: '', end: LEGACY }), GHOST)
  assert.equal(XP.doorParas(GHOST, C.view({ found: [{ id: 'watch' }] })), GHOST)
})

test('拾到钥匙但未开门：只给开门操作，不提前显示正文或旧分支', () => {
  for (const bag of [C.view({ keyEnd: LEGACY, found: [{ id: 'key' }] }), C.view({ found: [{ id: 'key' }] })]) {
    const out = XP.doorParas(GHOST, bag)
    assert.deepEqual(out.map(x => x.kind), ['choice'])
    assert.equal(out[0].blockKey, 'carol')
    assert.deepEqual(out[0].opts, [{ n: 1, t: '用钥匙开门' }])
    assert.equal(out[0].busy, false)
    assert.equal(require('../../pages/play/utils/story-tap.js').storyEndReady(out), false)
  }
})

test('新旧开门记录与旧 pass 均保留 A/B 章节、配音、结算标题及统计键', () => {
  for (const door of ['open', 'pass']) for (const [code, key, name] of [
    ['XMAS_FUTURE', 'future', '未来之灵'], ['XMAS_PAST', 'past', '过去之灵'],
  ]) {
    const carolBag = C.view({ found: [{ id: 'key' }], door, keyEnd: LEGACY })
    const title = '结局一 · ' + name
    const page = Object.assign(XP.methods(), {
      data: { carol: true, chapter: { ending: true }, carolBag, allDone: true, nodes: [], topicId: 9920001 },
      _look: { palette: 'XMAS' }, _lifeEndingMeta: { code, title },
      setData(patch) { Object.assign(this.data, patch) },
    })
    const paras = [{ kind: 'text', text: name, narrationVoice: key + '.m4a' }]
    assert.equal(page._carolParas(paras), paras)
    assert.equal(page._xmasFinale(false), true)
    const model = page.data.xmasFinale
    assert.deepEqual([model.ending, model.endingShort, model.endingKey], [title, name, key])
  }
})

test('开门只提交 open，重复点击不重复写，只有背包更新才放行正文', async () => {
  const acts = []
  const prev = global.Component
  let pick
  global.Component = def => { pick = def.methods }
  try { require('../../pages/playkit/components/carol-pick/index.js') } finally {
    if (prev) global.Component = prev
    else delete global.Component
  }
  const component = { door: pick.door, _post(id, act) { acts.push([id, act]); return Promise.resolve(true) } }
  let layouts = 0
  const page = Object.assign(XP.methods(), {
    data: { carol: true, chapter: { ending: true }, chapterFull: true },
    selectComponent: () => component,
    setData(patch) { Object.assign(this.data, patch) },
    openChapterFull() { layouts++ },
  })
  page.carolDoor(0)
  assert.deepEqual(acts, [])
  page.onCarolBag({ detail: C.view({ found: [{ id: 'key' }] }) })
  assert.equal(layouts, 1)
  page.carolDoor(1)
  page.carolDoor(0)
  page.carolDoor(0)
  assert.deepEqual(acts, [['key', 'open']])
  await Promise.resolve()
  assert.equal(page._carolParas(GHOST)[0].kind, 'choice')
  page.onCarolBag({ detail: C.view({ found: [{ id: 'key' }], door: 'open' }) })
  assert.equal(layouts, 2)
  assert.equal(page._carolParas(GHOST), GHOST)
  page.carolDoor(0)
  assert.deepEqual(acts, [['key', 'open']])
})

test('背包只读已有的 open / pass，忽略旧版正文与未知选择', () => {
  const v = C.view({ items: [{ id: 'key', name: '库房钥匙', kind: 'key' }], found: [{ id: 'key' }], bag: ['key'], door: 'open', keyEnd: LEGACY })
  assert.equal(v.door, 'open')
  assert.ok(!('end' in v) && !('keyEnd' in v))
  assert.equal(C.view({}).door, '')
  assert.equal(C.view({ door: 'unknown' }).door, '')
  assert.equal(XP.doorParas(GHOST, C.view({ keyEnd: LEGACY })), GHOST)
})

test('接线:选项点击交给 carolDoor,结局章经 _carolParas,开门走 /api/xmas-card/item', () => {
  assert.match(read('pages/play/utils/cast-play.js'), /if \(item\.blockKey === 'carol'\) \{ this\.carolDoor\(index\); return; \}/)
  assert.match(read('pages/play/index.js'), /this\._castParas\(this\._carolParas\(items\)\)/)
  const xp = read('pages/play/utils/xmas-play.js')
  assert.match(xp, /d\.carol && \(d\.chapter \|\| \{\}\)\.ending && !this\._chapterReadCursor \? doorParas\(items, d\.carolBag\) : items/)
})

test('顶栏背包数含圣诞颂歌的六件', () => {
  const wxml = read('pages/play/index.wxml')
  const n = 'themeBag.counts.items + themeBag.counts.clues + (carolBag.used || 0)'
  assert.ok(wxml.includes('<text class="pbag-n" wx:if="{{' + n + '}}" aria-hidden="true">{{' + n + '}}</text>'))
})
