'use strict'
const { test } = require('node:test')
const assert = require('node:assert/strict')
const xml = require('node:fs').readFileSync(require.resolve('../../pages/play/index.wxml'), 'utf8')
const editor = require('../../pages/publish/utils/publish/pro-editor-story')
const trail = require('../../pages/play/utils/chapter-trail')
let page
global.Page = config => { page = config }
global.getApp = () => ({ globalData: {}, getUserID: () => 1, sendRequest() {} })
global.wx = {
  getSystemInfoSync: () => ({ windowWidth: 320, windowHeight: 568 }),
  getStorageSync() {}, setStorageSync() {}, removeStorageSync() {}, showToast() {},
  nextTick: fn => fn(),
}
require('../../pages/play/index')
const continuous = require('../../pages/play/utils/story-continuous')
const photos = Array.from({ length: 9 }, (_, i) => ({ url: '/' + i + '.jpg' }))
const block = { type: 'gallery', layout: 9, key: 'nine', images: photos, altText: '一组' }

function show(blocks, on, extra) {
  const p = { ...page, data: structuredClone(page.data), measureChapter() {},
    setData(patch, done) {
      for (const [k, v] of Object.entries(patch)) {
        const keys = k.replace(/\[(\d+)\]/g, '.$1').split('.')
        const last = keys.pop()
        keys.reduce((o, key) => o[key] ??= {}, this.data)[last] = v
      }
      done?.call(this)
    },
  }
  Object.assign(p.data, { chapter: { id: 1, blocks }, lookOn: true, reducedMotion: true }, extra)
  p.data.dice.on = on
  if (on) p.data.order = 'read' // 已经走完掷骰、分点和路线，进入阅读
  p.openChapterFull()
  return p
}

for (const dice of [false, true]) {
  test('编辑上送到故事流，九图只占一个段落，点中间图可翻全组，掷骰 ' + dice, () => {
    const chapter = editor.materializeChapter({ name: '练习', nodes: [], blocks: [block, { type: 'divider', key: 'd' }] })
    const payload = JSON.parse(JSON.stringify(editor.toPayloadChapter(chapter)))
    const p = show(payload.blocks, dice, { isPreview: !dice })
    const rows = p.data.chapterParas
    assert.deepEqual(rows.map(b => b.kind), ['grid', 'divider'])
    assert.deepEqual(rows[0].urls, photos.map(b => b.url))
    assert.equal(rows[0].altText, '一组')
    const tile = xml.match(/<view [^>]*class="story-grid__cell"[^>]*>/)?.[0]
    assert.ok(tile)
    assert.deepEqual(rows[0].slots, photos.map((_, k) => ({ k })))
    assert.match(tile, /wx:for="{{item.slots}}" wx:for-item="slot" wx:key="k"/)
    const handler = tile.match(/catchtap="(\w+)"/)[1]
    const dataset = {}
    for (const [, key, expr] of tile.matchAll(/data-(\w+)="{{([\w.\[\]]+)}}"/g)) {
      dataset[key] = expr.replace('[slot.k]', '.4').split('.').reduce((v, k) => v[k], { item: rows[0] })
    }
    let seen
    wx.previewImage = args => { seen = args }
    p[handler]({ currentTarget: { dataset } })
    assert.equal(seen.current, photos[4].url)
    assert.deepEqual(seen.urls, rows[0].urls)
    const path = 'chapterParas[0]'
    p._imgFar({ p: path, u: '/stale', far: 1 })
    assert.ok(!rows[0].far)
    p._imgFar([{ p: path, u: photos[0].url, far: 1 }])
    assert.equal(rows[0].far, true)
    p._imgFar({ p: path, u: photos[0].url, far: 0 })
    assert.equal(rows[0].far, false)
  })
}

test('少图排紧，前章同版式，单图、无标记组和相册维持旧结构', () => {
  const partial = { ...block, images: [photos[0], null, { url: '' }, ...photos.slice(2, 5)] }
  const rows = continuous.chapterItems({ blocks: [partial, { ...block, layout: undefined }] })
  assert.equal(rows[0].kind, 'grid')
  assert.deepEqual(rows[0].urls, ['/0.jpg', '/2.jpg', '/3.jpg', '/4.jpg'])
  assert.equal(rows.filter(b => b.kind === 'image').length, 9)
  const legacy = show([{ ...block, layout: 1, images: [photos[0]] }, { type: 'dream', images: [photos[1]] }], false)
  assert.deepEqual(legacy.data.chapterParas.map(b => b.kind), ['image', 'dream'])
  assert.equal(legacy.data.chapterParas[0].altText, '一组')
  assert.equal(show([block], false, { carol: true }).data.chapterParas.filter(p => p.kind === 'image').length, 9)
})

test('只有九宫格也可读，站后九宫格不被跳章，空组不拦路', () => {
  assert.equal(trail.hasReadableStory([block]), true)
  assert.equal(trail.hasTrailingContent([{ type: 'node', nodeId: 1 }, block]), true)
  assert.equal(trail.hasReadableStory([{ ...block, images: [] }]), false)
})

test('整组共享一处模板，离屏与断网仍保留方格，读屏逐张报序号', () => {
  const template = xml.match(/<template name="photoGrid">([\s\S]*?)<\/template>/)?.[1]
  assert.equal(xml.match(/is="photoGrid"/g)?.length, 2)
  const [prior, current] = xml.split('wx:for="{{plim.head(chapterParas, paraLimit)}}"')
  assert.match(prior, /is="photoGrid" data="{{item, path: 'chapterPrior\[/)
  assert.match(current, /is="photoGrid" data="{{item, path: 'chapterParas\[/)
  assert.match(template, /!imgOff && !item\.far && !netOff/)
  assert.match(template, /img\.fit\(item\.urls\[slot\.k\], imgCtx, gridSize, true\)/)
  assert.match(template, /aria-label="[^"]*index \+ 1[^"]*item\.urls\.length/)
  assert.match(template, /lazy-load="true"/)
})

test('回翻前章，单图有图说、相册整组可点且不串到当前章、分割线顺序不变', () => {
  const single = { ...block, layout: 1, images: [photos[0]] }
  const album = { type: 'dream', title: '图册', images: [{ ...photos[1], line: '一' }, { ...photos[2], line: '二' }] }
  assert.equal(trail.hasTrailingContent([{ type: 'node', nodeId: 1 }, single]), true)
  const items = continuous.chapterItems({ blocks: [single, album, { type: 'divider' }] })
  assert.deepEqual(items.map(it => it.kind), ['image', 'dream', 'divider'])
  assert.equal(items[0].altText, single.altText)
  const p = show([{ ...album, title: '现在' }, { ...album, title: '另一本' }], false)
  p.data.chapterPrior = [{ items }]
  assert.deepEqual(items[1].strip, p.data.chapterParas[0].strip)
  const opener = xml.match(/<view [^>]*class="chfull__album"[^>]*>/)[0]
  assert.match(opener, /data-prior="{{prior}}"/)
  assert.match(opener, /data-i="{{pos}}"/)
  assert.match(xml, /is="photoAlbum" data="{{item, prior:ci, pos:index,/)
  const handler = opener.match(/catchtap="(\w+)"/)[1]
  const tap = dataset => p[handler]({ currentTarget: { dataset } })
  tap({ prior: 0, i: 1 })
  assert.deepEqual(p.data.album.images, album.images)
  assert.equal(p.data.album.title, album.title)
  p.closeAlbum()
  tap({ prior: 1, i: 1 })
  assert.equal(p.data.album.show, false)
  tap({ i: 0 })
  assert.equal(p.data.album.title, '现在')
  assert.equal(p.data.album.cur, 0)
  const pick = (dataset, shot) => p[handler]({ currentTarget: { dataset }, mark: { shot } })
  pick({ i: 0 }, 1)
  assert.equal(p.data.album.cur, 1)
  pick({ prior: 0, i: 1 }, 3)
  assert.equal(p.data.album.cur, 1, '循环补位映射到原图')
  assert.equal(p.data.album.title, album.title)
  assert.ok(xml.includes('class="chfull__album-tile" mark:shot="{{shot.k}}"'))
})

test('旧回包中的素材号不进图片组件或原图预览，前章相册也一样', () => {
  const images = [{ url: 'media-asset:42' }, { url: '/images/home-banner-2.jpg' }]
  const blocks = [{ ...block, images }, { type: 'dream', images }]
  for (const rows of [show(blocks, false).data.chapterParas, continuous.chapterItems({ blocks })]) {
    assert.doesNotMatch(JSON.stringify(rows), /media-asset:/)
    assert.equal(rows[0].urls[1], images[1].url)
    assert.equal(rows[1].images[1].url, images[1].url)
  }
})

test('公开章卡没有章封面时选可见组图，锁章和未解析引用不入图', () => {
  const { buildChapterCards } = require('../../pages/topic/utils/chapter-cards')
  const chapter = { templateCount: 1, name: '练习', blocks: [
    { type: 'gallery', layout: 9, images: [{ url: 'media-asset:1' }, photos[4]] }] }
  const card = extra => buildChapterCards([{ ...chapter, ...extra }], '/cover')[0]
  assert.equal(card({}).img, photos[4].url)
  assert.equal(card({ locked: true }).img, '/cover')
  assert.equal(card({ chapterLocked: true }).img, '/cover')
  assert.equal(card({ blocks: [{ type: 'dream', images: [photos[2]] }] }).img, photos[2].url)
  assert.equal(card({ imgArr: '/chapter' }).img, '/chapter')
  const { buildStoryCards } = require('../../pages/topic/utils/topic-motion')
  const fan = extra => buildStoryCards({ chaptersList: [{ ...chapter, ...extra }], imgUrl: '/cover' })[0]
  assert.equal(fan({}).img, photos[4].url)
  assert.equal(fan({ locked: true }).img, '/cover')
  assert.equal(fan({ blocks: [{ type: 'dream', images: [photos[2]] }] }).img, photos[2].url)
  assert.equal(fan({ imgArr: '/chapter' }).img, '/chapter')
})

test('坏图只标当前格，换章后旧错误不污染新图，缩略失败先退原图', () => {
  const p = show([block], false)
  const item = p.data.chapterParas[0]
  const fail = raw => p.onImgRenditionError({ currentTarget: { dataset: { raw, grid: 'chapterParas[0]', slot: 4 } } })
  fail('/old.jpg')
  assert.ok(!item.slots[4].failed)
  const original = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/' + 'a'.repeat(32) + '.jpg?Signature=a&Expires=1&OSSAccessKeyId=b'
  item.urls[4] = original
  p.data.imgCtx = { base: 'https://img.example.test', skip: {} }
  fail(original)
  assert.ok(!item.slots[4].failed)
  fail(original)
  assert.deepEqual(item.slots.map(s => !!s.failed), photos.map((_, i) => i === 4))
})

test('整组暂不可用时仍保留故事段落和格位', () => {
  const images = photos.map(() => ({ url: '', unavailable: true }))
  for (const group of [{ ...block, images }, { type: 'dream', images: images.slice(0, 6) }]) {
    assert.equal(trail.hasReadableStory([group]), true)
    assert.equal(trail.hasTrailingContent([{ type: 'node', nodeId: 1 }, group]), true)
    const [row] = show([group], false).data.chapterParas
    assert.equal((row.urls || row.images).length, group.images.length)
  }
})
