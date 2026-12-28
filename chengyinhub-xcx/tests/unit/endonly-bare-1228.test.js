'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const playOrder = require('../../pages/play/utils/play-order.js')

const flipSrc = fs.readFileSync(path.join(__dirname, '../../pages/playkit/components/chapter-flip/index.js'), 'utf8')

test('chapter-flip: endOnly 淡出时也触发 bare，避免第二章正文在 900ms 淡出期间全黑', () => {
  const m = /_fade\(\)\s*\{([\s\S]*?)\n\s*\},/.exec(flipSrc)
  assert.ok(m, '_fade() not found')
  assert.match(m[1], /this\.data\.endOnly[\s\S]*?triggerEvent\('bare'\)/, '_fade() must trigger bare for endOnly dice chapters')
})

test('play-order: onGateBare 在 endOnly 时同时置 under:true 露出底下第二章正文', () => {
  const patch = []
  const page = Object.assign(
    {
      data: { chapterGate: { show: true, endOnly: true, under: false, bare: false } },
      setData(p) { patch.push(p) },
    },
    playOrder.methods
  )
  page.onGateBare()
  assert.equal(patch.length, 1)
  assert.equal(patch[0]['chapterGate.bare'], true)
  assert.equal(patch[0]['chapterGate.under'], true)
})
