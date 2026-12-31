'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { open } = require('../story-page/kit')
const { tree, PLAY } = require('../story-page/film-draw')

async function paint(count, cold, failed = true) {
  const w = await open()
  const p = w.page, d = p.data
  const nodes = Array.from({ length: 7 }, (_, i) => ({
    chapterId: 1 + Math.floor(i / 2), nodeId: i + 1, name: '站' + i, done: i < count,
    story: i < count ? '对，表不见了' : ''
  }))
  const id = nodes[count - 1].chapterId
  const chapter = { id, name: '关门以前', cover: 'https://example.invalid/missing.jpg', blocks: [
    { type: 'text', content: '失物招领处的灯还亮着' }, { type: 'node', nodeId: count },
    { type: 'text', content: '店主把账本合上' }, { type: 'node', nodeId: count + 1 }
  ] }
  Object.assign(d, { modern: true, lookOn: true, lookClass: 'look--cyber look-dice', chapter, nodes,
    nextNode: nodes[count], total: 7, chapterFull: !cold, reducedMotion: true, sky: false })
  Object.assign(d.dice, { on: true, ready: !cold, scene: 'story' })
  try {
    p.openChapterFull()
    const i = d.chapterParas.findIndex(x => x.kind === 'cover')
    assert.equal(i, 3)
    const row = d.chapterParas[i]
    if (failed && d.dice.ready && row.pic) p.onStoryPic({ currentTarget: { dataset: { i } }, detail: { type: 'pic-fail', payload: { id: row.pic.id } } })
    else if (failed) {
      const xml = require('node:fs').readFileSync(PLAY + '.wxml', 'utf8')
      const fail = xml.match(/<image class="chfull__cover hero__img"[^>]*data-cap="{{chapter.description[^>]*binderror="(\w+)"/)[1]
      assert.match(xml, /data-cover-i="{{index}}" binderror="onImgRenditionError"/)
      p[fail]({ type: 'error', detail: {}, currentTarget: { dataset: { raw: 'old', hero: 'old', coverI: i } } })
      assert.ok(!row.pic?.gone, '旧图迟回不能收走新图')
      p[fail]({ type: 'error', detail: {}, currentTarget: { dataset: { raw: row.url, hero: row.url, coverI: i } } })
    }
    d.dice.ready = true
    p.openChapterFull()
    const rows = []
    function walk(list) {
      for (const [, tag, attrs, kids] of list) {
        if (tag === '#') continue
        if (attrs.class?.split(' ').includes('chfull__para')) rows.push([attrs, kids])
        else walk(kids)
      }
    }
    walk(tree(PLAY, d, () => null))
    return rows.slice(2, 5)
  } finally { w.close() }
}

for (const count of [1, 5]) test('WebView ' + count + '/7 冷开与新开，取不到的章首图不撑开回应和下一行', async () => {
  const layout = []
  for (const cold of [false, true]) {
    const rows = await paint(count, cold)
    assert.equal(rows.length, 3)
    assert.match(JSON.stringify(rows[0]), /对，表不见了/)
    assert.match(JSON.stringify(rows[2]), /店主把账本合上/)
    assert.match(rows[1][1][0][2].class, /is-gone/)
    layout.push(rows.map(([attrs]) => [attrs.class, attrs.style]))
    const ok = await paint(count, cold, false)
    assert.match(ok[1][1][0][2].class, /dice-cover/, '有效章首图仍在原位')
  }
  assert.deepEqual(layout[1], layout[0], '回应、收起的图片、下一段三行采用相同布局')
})
