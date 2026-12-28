'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { methods } = require('../../../pages/playrun/story/way.js')
const { MS } = require('../../../pages/playrun/components/story-side/carry.js')

function change(t, reducedMotion, measure = true) {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  global.wx = { getWindowInfo: () => ({ windowHeight: 844 }) }
  t.after(() => { delete global.wx })
  const dice = { on: true, maps: true, way: { way: { title: '3' } } }
  const page = {
    ...methods({ trail: { gapBefore: () => null }, resume: { read: () => ({}), patch() {} } }),
    data: { chapterFull: true, chapter: { id: 2 }, dice, reducedMotion },
    _chapterTrailNext: { id: 3 },
    _runSessionScope() {},
    setData(patch) {
      for (const key in patch) dice[key.slice(5)] = patch[key]
      if (dice.fly) assert.ok(dice.hush && !dice.maps, '章名在路上时不能露正文和地图')
    },
    continueChapterStory() {
      this.data.chapter = this._chapterTrailNext
      assert.equal(!!dice.hush, !reducedMotion)
    },
    createSelectorQuery() {
      return { select() { return this }, boundingClientRect(fn) { this.read = fn; return this },
        exec() { if (measure) this.read({ left: 30, top: 180, height: 30 }) } }
    }
  }
  page._wayGo({ x: 30, y: 400, w: 330, h: 30 })
  return page
}

test('第二章到第三章：从量位置到章名走完，整段不露新章地图和正文', t => {
  const p = change(t, false), { dice } = p.data
  t.mock.timers.tick(40)
  t.mock.timers.tick(40)
  assert.equal(dice.fly.fly.to.y, 180)
  t.mock.timers.tick(MS - 1)
  assert.ok(dice.fly && dice.hush)
  t.mock.timers.tick(41)
  assert.ok(!dice.fly && !dice.hush)
  assert.equal(p.data.chapter.id, 3)
})

test('减动换章当帧可读，不等量位置', t => {
  const { data } = change(t, true)
  assert.equal(data.chapter.id, 3)
  assert.ok(!data.dice.hush && !data.dice.fly && data.dice.maps)
})

test('量不到标题、手动收起时也恢复正文', t => {
  const p = change(t, false, false)
  t.mock.timers.tick(40)
  p._wayDone()
  assert.ok(!p.data.dice.hush && !p.data.dice.fly)
})

test('当前章前留出锚点上方的距离，前章仍在同一滚动区', () => {
  const read = file => fs.readFileSync(path.join(__dirname, '../../../pages/play', file), 'utf8')
  const wxml = read('index.wxml')
  const offset = /id="chapter-cur"[^>]*dice.on \? '(\d+)rpx'/.exec(wxml)[1]
  const gap = /\.play\.look-dice \.chfull\.has-cards\.is-proto \.chprior__cur\s*\{\s*margin-top:\s*(\d+)rpx/.exec(read('flow.wxss'))
  assert.equal(gap && gap[1], offset)
  assert.match(wxml, /class="chfull__scroll[^>]*dice\.hush \? ';opacity:0'/)
  assert.match(wxml, /chapterPrior[\s\S]*dice\.past\.c === c\.id[\s\S]*id="chapter-cur"[\s\S]*id="diceLead"/)
})
