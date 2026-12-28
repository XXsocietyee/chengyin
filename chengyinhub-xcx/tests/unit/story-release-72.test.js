'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const harness = require('../helpers/route-playthrough-page.js')

function setup() {
  harness.installGlobals()
  const config = harness.loadPageConfig()
  return () => harness.makePage(config, { topicId: 1 })
}

test('未读到的对白：临时隐藏保留观察，连续退页只断开本页的观察', () => {
  const page = setup(), active = new Set()
  function watch() {
    const p = page()
    p.createIntersectionObserver = () => ({
      relativeTo() { return this },
      observe() { active.add(this) },
      disconnect() { assert.ok(active.delete(this)) }
    })
    p._castPending = [{ hear: assert.fail }]
    p._castParas([])
    return p
  }
  const other = watch()
  for (let i = 0; i < 11; i++) {
    const p = watch()
    p.onHide()
    assert.equal(active.size, 2)
    p.onUnload()
    assert.deepEqual([...active], [other._castEye])
    assert.equal(p._castEye, null)
  }
  other.onUnload()
  assert.equal(active.size, 0)
})

test('下一拍前卸载：释放已创建的观察器和等待排版的对白，不再挂监听', () => {
  const p = setup()(), ticks = []
  let closed = 0
  wx.nextTick = fn => ticks.push(fn)
  p.createIntersectionObserver = () => ({
    relativeTo: assert.fail,
    disconnect() { closed++ }
  })
  p._castPending = [{ hear: assert.fail }]
  p._castParas([])
  p._castPending = [{ hear: assert.fail }]
  p.onUnload()
  ticks.forEach(fn => fn())
  assert.equal(closed, 1)
  assert.equal(p._castPending, null)
})

function canvas(t) {
  const page = setup(), book = require('../playrun/mem/book.js').createBook()
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const jobs = [], writes = []
  wx.createOffscreenCanvas = book.canvas
  wx.canvasToTempFilePath = job => jobs.push(job)
  function begin() {
    const p = page()
    Object.assign(p.data, { dice: { on: true, scene: 'boot' }, order: 'dice', chapterFull: true, reducedMotion: true })
    p._diceP = new Promise(() => {})
    p._syncChapterWx = () => {}
    p._chapterWeather = () => ''
    p._diceSet = patch => { if (patch.hold) writes.push(patch.hold.img) }
    assert.ok(p._diceOpen())
    t.mock.timers.tick(300)
    return p
  }
  return { begin, book, jobs, writes }
}

test('开局底图导出中连续退页：底图和星云画布当场释放，旧回执不影响下一页', t => {
  const { begin, jobs, book, writes } = canvas(t)
  for (let i = 0; i < 11; i++) {
    const p = begin()
    assert.equal(book.left().length, 2)
    p.onUnload()
    assert.deepEqual(book.left(), [])
  }
  const next = begin()
  const current = jobs.pop()
  for (const job of jobs) job.success({ tempFilePath: 'a' })
  assert.equal(book.left().length, 2)
  assert.deepEqual(writes, [])
  current.success({ tempFilePath: 'b' })
  assert.deepEqual(writes, ['b'])
  next.onUnload()
  assert.deepEqual(book.left(), [])
  assert.deepEqual([...book.used], [])
})

test('导出同步抛错时不等卸载就释放两张画布', t => {
  const { begin, book } = canvas(t)
  let allocated
  wx.canvasToTempFilePath = () => { allocated = book.left().length; throw new Error() }
  const p = begin()
  assert.equal(allocated, 2)
  assert.deepEqual(book.left(), [])
  p.onUnload()
})
