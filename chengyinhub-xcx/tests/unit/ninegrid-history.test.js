'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const history = require('../../pages/play/utils/play-history')

test('已读章节仅保留明确标记的九宫格、整组说明和已获图片', () => {
  const scope = history.scope('1', '0', '2', '3')
  const grid = { type: 'gallery', key: 'g', layout: 9, altText: '图组', images: [{ url: '/1', line: '私有' }, { url: '/2' }] }
  const blocks = [grid, { ...grid, when: {} }, { ...grid, beat: 'enter' }, { ...grid, layout: 2 }, { ...grid, images: [] }]
  const saved = history.project({ ...scope, configVersion: '1', nodes: [], narrativeAvailable: true,
    readOnly: true, chapters: [{ chapterId: '4', complete: true, blocks }] }, scope)
  assert.deepEqual(saved.chapters[0].blocks, [{ ...grid, images: [{ url: '/1' }, { url: '/2' }] }])
  const items = history.preceding(saved, '5', [{ id: '4' }, { id: '5' }])
  assert.equal(items.length, 1)
  assert.equal(items[0].readOnly, true)
  assert.equal(items[0].kind, 'grid')
  assert.equal(items[0].altText, '图组')
  assert.deepEqual(items[0].urls, ['/1', '/2'])
})
