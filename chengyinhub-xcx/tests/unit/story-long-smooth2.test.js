'use strict'
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const H = require('../helpers/route-playthrough-page.js')
H.installGlobals()
const cfg = H.loadPageConfig()
const root = '../../pages/play/'
const src = path => fs.readFileSync(require.resolve(root + path), 'utf8')
const tone = require(root + 'utils/chapter-switch.js')

function book(t, count) {
  t.mock.timers.enable({ apis: ['Date','setTimeout'], now: 50000 })
  const p = H.makePage(cfg, { topicId: 1 }), writes = [], live = new Set()
  const chapters = Array.from({ length: count }, (_, id) => {
    const items = []
    for (let k = 0; k < 20; k++) {
      items.push({ i: k * 2, kind: 'text', text: '字'.repeat(100), in: true })
      items.push({ i: k * 2 + 1, kind: 'image', url: id + '-' + k, in: true })
    }
    return { id: id + 1, items }
  })
  p._look = { style: 'STARDUST', palette: 'DEFAULT' }
  Object.assign(p.data, { kitReady: true, dice: { on: true }, chapterFull: true, chapterCards: chapters,
    chapterPrior: chapters.slice(0, -1), chapter: chapters.at(-1), chapterParas: chapters.at(-1).items })
  const set = p.setData
  p.setData = (x, cb) => { writes.push(x); set(x, cb) }
  p.createIntersectionObserver = () => {
    const io = { relativeToViewport() { return this }, relativeTo() { return this },
      observe(sel, fn) { this.sel = sel; this.fn = fn; live.add(this) }, disconnect() { live.delete(this) } }
    return io
  }
  t.after(() => { p._skyUnwatch(); tone.clear(p) })
  return { p, writes, live, chapters }
}

for (const n of [1, 3, 7]) test(n + ' 章全部展开，每章两千字二十图：同次滑停只发一份离屏图变化', t => {
  const { p, chapters, writes } = book(t, n)
  const m = {}
  assert.match(src('index.wxml'), /bindscroll="{{slines.scroll}}"/)
  new Function('module', 'getDate', src('utils/wxs/story-lines.wxs'))(m, () => new Date(Date.now()))
  let top = 0
  const pictures = chapters.flatMap(({ items }, c) => items.flatMap((item, i) => {
    if (item.kind !== 'image') return []
    const state = {}, y = (c * 20 + (i - 1) / 2) * 640
    const path = (c + 1 === n ? 'chapterParas' : 'chapterPrior[' + c + '].items') + '[' + i + ']'
    return [{ getState: () => state, getDataset: () => ({ p: path, u: item.url, far: +!!item.far, h: item.h || 0 }),
      getBoundingClientRect: () => ({ top: y - top, height: 240 }) }]
  }))
  const instance = { getDataset: () => ({ dice: 1, rm: 1 }), getBoundingClientRect: () => ({ top: 0, height: 844 }) }
  const scroll = () => m.exports.scroll({ instance, detail: { scrollTop: top, scrollHeight: n * 12800 } },
    { selectAllComponents: () => pictures, callMethod: (k, v) => p[k](v) })
  const logs = () => writes.filter(x => Object.keys(x).some(k => /\.(far|h)$/.test(k)))
  p._storyAt = Date.now()
  top = 3100
  scroll()
  t.mock.timers.tick(20)
  top = 0
  scroll()
  // 原位置换了图，不准用旧的量测回写
  chapters.at(-1).items.at(-1).url = 'replacement'
  assert.ok(!chapters[0].items[1].far)
  writes.length = 0
  t.mock.timers.tick(200)
  assert.ok(!chapters[0].items[1].far)
  assert.ok(!chapters.at(-1).items.at(-1).far)
  assert.ok(chapters[0].items[15].far && chapters[0].items[15].h === 240)
  t.diagnostic(JSON.stringify({ images: pictures.length, writes: logs().length, bytes: Buffer.byteLength(JSON.stringify(logs())) }))
  assert.equal(logs().length, 1)
  writes.length = 0
  top = (n * 20 - 4) * 640
  scroll()
  assert.ok(!chapters.at(-1).items[33].far)
  assert.ok(logs().length <= 1)
})

test('七章 Skyline 连续滑停和换章：观察器不累积，视口无回调时只保留本次补量', t => {
  const { p, live, chapters, writes } = book(t, 7)
  p._sky = true
  const query = []
  p.createSelectorQuery = () => ({ select() { return this }, boundingClientRect() { return this }, exec(fn) { query.push(fn) } })
  for (const c of chapters) {
    p.data.chapter = c
    p.data.chapterParas = c.items
    p.data.chapterPrior = chapters.slice(0, c.id - 1)
    p._skyWatch()
    p._readStoryMoments({ top: 0, height: 844 }, [])
    assert.deepEqual([...live].map(io => io.sel).sort(), c.id === 1 ? ['.st-line'] : ['.chprior__end', '.st-line'])
  }
  writes.length = 0
  for (let i = 1; i <= 30; i++) {
    p._skyScrollJS(i * 600, 89600)
    t.mock.timers.tick(180)
  }
  t.diagnostic(JSON.stringify({ observers: live.size, pending: p._skyProbes.size, writes: writes.length }))
  assert.equal(writes.length, 0)
  assert.ok(p._skyProbes.size <= 1)
  const count = query.length
  query[0]([{ top: 0, height: 844 }])
  assert.equal(query.length, count)
  t.mock.timers.tick(400)
  assert.equal(p._skyProbes.size, 0)
  p._skyUnwatch()
  tone.clear(p)
  assert.equal(live.size, 0)
})
