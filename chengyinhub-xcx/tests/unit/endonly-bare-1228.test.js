'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const playOrder = require('../../pages/play/utils/play-order.js')

const flipSrc = fs.readFileSync(path.join(__dirname, '../../pages/playkit/components/chapter-flip/index.js'), 'utf8')
const wxssSrc = fs.readFileSync(path.join(__dirname, '../../pages/play/index.wxss'), 'utf8')
const corridorSrc = fs.readFileSync(path.join(__dirname, '../../pages/publish/fabu/theme-corridor.js'), 'utf8')

test('chapter-flip: endOnly 淡出时也触发 bare，避免第二章正文在 900ms 淡出期间全黑', () => {
  const m = /_fade\(\)\s*\{([\s\S]*?)\n\s*\},/.exec(flipSrc)
  assert.ok(m, '_fade() not found')
  assert.match(m[1], /this\.data\.endOnly[\s\S]*?triggerEvent\('bare'\)/)
})

test('play-order + index.wxss: onGateBare 在 endOnly 时置 under:true，且 is-bare 时 .chh 立即不透明', () => {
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
  assert.match(wxssSrc, /\.chfull\.is-bare \.chh \{ opacity: 1; transform: none; transition: none; \}/)
})

test('UI-GATE-0: theme-corridor 两条提示均不超过 16 字；direct-question 显式调 retryContinue', () => {
  const toasts = [...corridorSrc.matchAll(/cyToast\('([^']+)'\)/g)].map((m) => m[1])
  assert.ok(toasts.length >= 2)
  for (const t of toasts) assert.ok(t.length <= 16, `toast > 16 chars: ${t} (${t.length})`)
  const dqSrc = fs.readFileSync(path.join(__dirname, '../../pages/play/utils/direct-question.js'), 'utf8')
  assert.match(dqSrc, /pk\.retryContinue\(\)/)
})
