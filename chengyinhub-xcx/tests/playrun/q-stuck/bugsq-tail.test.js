'use strict'
// 真机第 9-7 条（划到最底一整屏空白）里能在这里量的一半：进页头一遍铺正文、还没滑过，不垫高
const test = require('node:test'), assert = require('node:assert/strict'), T = require('../../../pages/play/utils/story-tail.js')

test('进页还没滑过就铺正文：底下不垫那一大截；滑过以后才垫', (t) => {
  const p = Object.assign({ data: { dice: { on: true }, quiz: {}, playKit: {}, chapterFull: true, tail: 0, chapterParas: ['甲', '乙'] }, _sky: true }, T.methods())
  p.setData = (d) => Object.assign(p.data, d)
  t.after(() => clearTimeout(p._tailT)); p._tailOn()
  p.setData({ chapterParas: ['丙'] }); assert.equal(p.data.tail, 0, '停在最上面够不着底，垫了反而能划进一屏空白')
  p._storyAt = 1; p.setData({ chapterParas: ['丁'] });   // 原样再写一遍不算变矮（base-11），这里换了字
   assert.equal(p.data.tail, T.TALL)
})
