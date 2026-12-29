'use strict'
// 点赞统一(2026-12-05,liquid-rebound 原型 §9):帖文卡与帖文详情同一种「弹到 1.32 再落位」,
// 都走弹跳档 token;卡片保留六点散开与数字滚动;点亮那一下一次轻触感(减动效不震)。
const assert = require('node:assert/strict')
const test = require('node:test')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const { createRequire } = require('node:module')
const ROOT = path.resolve(__dirname, '../..')
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8')
const frames = (css, name) => new RegExp('@keyframes ' + name + '\\s*\\{([\\s\\S]*?)\\n\\}').exec(css)[1].replace(/\s+/g, ' ').trim()

test('两处点赞同一条弹跳:1 → 1.32 → 1,弹跳档 token', () => {
  const card = read('components/cy/post-card/index.wxss')
  const detail = read('pages/square/detail/index.wxss')
  const shared = read('style/like-pop.wxss')
  for (const css of [card, detail]) {
    assert.ok(css.includes('@import "../../../style/like-pop.wxss";'))
    assert.doesNotMatch(css, /@keyframes (?:pc|cy)-like-pop\b/)
  }
  assert.match(frames(shared, 'cy-like-pop'), /35% \{ transform: scale\(1\.32\); \}/)
  assert.match(card, /\.is-pop \.post-card__heart \{ animation: cy-like-pop var\(--cy-motion-spring-bouncy\) var\(--cy-spring-bouncy\) both; \}/)
  assert.match(detail, /\.act--like\.is-bursting \.act-ico \{\s*animation: cy-like-pop var\(--cy-motion-spring-bouncy\) var\(--cy-spring-bouncy\) both;/)
  // 卡片的六点散开与数字滚动仍在
  assert.match(card, /\.post-card__burst\.is-go \.post-card__burst-dot \{/)
  assert.match(card, /\.post-card__action-text\.is-roll \{/)
})

test('帖文卡点亮一次轻触感;取消赞 / 减动效不震', () => {
  const file = path.join(ROOT, 'components/cy/post-card/index.js')
  const vib = []
  global.wx = { vibrateShort: (o) => vib.push(o.type), getStorageSync: () => '' }
  try {
    let def
    vm.runInNewContext(fs.readFileSync(file, 'utf8'), { Component: (d) => { def = d }, require: createRequire(file), wx: global.wx,
      Behavior: (b) => b, setTimeout: () => 0, clearTimeout() {}, console, getApp: () => ({ globalData: {} }) }, { filename: file })
    const make = (data) => Object.assign({}, def.methods, { data: Object.assign({ post: { isLiked: 0 }, reducedMotion: false }, data),
      setData(v) { Object.assign(this.data, v) }, triggerEvent() {}, eventDetail: () => ({}) })
    make().emitLike()
    assert.deepEqual(vib, ['light'])
    make({ post: { isLiked: 1 } }).emitLike()
    assert.deepEqual(vib, ['light'], '取消赞不震')
    make({ reducedMotion: true }).emitLike()
    assert.deepEqual(vib, ['light'], '减动效不震')
  } finally { delete global.wx }
})
