'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { readPng } = require('../../../scripts/lib/png')
const { buildPage } = require('../../../scripts/dice-shot/page')
const { open } = require('../access-1228/browser')
const { LOOKS, PALS, choiceStyle } = require('../../../pages/playrun/core/look')
const { contrast } = require('../../../pages/playrun/skins')
const hex = rgb => '#' + rgb.map(x => Math.round(x).toString(16).padStart(2, '0')).join('')
function ratio(css, bg) {
  const [r, g, b, a = 1] = css.match(/[\d.]+/g).map(Number)
  return contrast(hex([r, g, b].map((v, i) => v * a + bg[i] * (1 - a))), hex(bg))
}

test('四套外观和各配色，禁用确认按实际画面底色比较新旧文字对比度', async t => {
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'ink-'))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  const p = await open(t)
  const html = buildPage(__dirname).html
  const worse = []
  for (const scene of ['dice', 'plain']) for (const look of LOOKS) for (const pal of PALS) {
    await p.setContent(html)
    const info = await p.evaluate(async opt => {
      await SHOT.open(opt)
      await SHOT.to(800)
      const P = SHOT.live, b = document.querySelector('.qs__go.is-muted')
      const style = getComputedStyle(b)
      const ink = style.color, inline = b.style.color
      b.style.removeProperty('color')
      const old = style.color
      b.style.color = inline
      const rect = b.getBoundingClientRect()
      return { ink, old, kind: P.s.data.kind, dice: P.s.data.dice, x: rect.x, y: rect.y, w: rect.width, h: rect.height }
    }, { scene, look, pal, reduced: true, w: 320, h: 568 })
    assert.equal(info.kind, choiceStyle(look))
    assert.equal(info.dice, scene === 'dice')
    const file = path.join(dir, 'shot.png')
    await p.screenshot({ path: file })
    const png = readPng(file)
    const y = Math.floor(info.y + info.h / 2)
    assert.ok(y > 0 && y < png.height && info.w > 0)
    const colors = [.25, .75].map(f => png.px(Math.floor(info.x + info.w * f), y))
    const min = css => Math.min(...colors.map(bg => ratio(css, bg)))
    const before = min(info.old), after = min(info.ink)
    assert.ok(Number.isFinite(before) && Number.isFinite(after))
    const row = [scene, look, pal, before.toFixed(2), after.toFixed(2)].join(' ')
    t.diagnostic(row)
    if (after < before) worse.push(row)
  }
  assert.deepEqual(worse, [])
})
