'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { css, root } = require('../access-1228/browser')
const { open, screens, targets } = require('./layout')
const draw = require('../story-page/film-draw')
const dir = root + '/pages/playkit/components/'

async function render(p, [width, height, scale], game, phase, cardInline = false, resultAction = '') {
  await p.setViewportSize({ width, height })
  const path = dir + 'playkit-' + game + '/index'
  const data = { show: true, full: true, fullPlay: true, vfIn: true, printed: true, phase, topSafe: 60 }
  const stage = { show: true, game, cardInline, resultAction, screen: true, contentTop: 80 }
  const rows = draw.tree(path, data, n => n.tag === 'cy-play-stage' ? { data: stage, kids: {} } : null)
  const style = [root + '/style/tokens', dir + 'play-stage/index', path].map(f => css(f + '.wxss', width)).join('\n')
  await p.setContent('<style>body{margin:0}*{animation:none!important;transition:none!important}' + style + '</style><div id="app"></div>')
  await p.evaluate(draw.browser)
  await p.evaluate(({ rows, scale, cardInline }) => {
    window.PATCH(rows, {})
    // film-draw 把默认插槽放在组件根旁，按 play-stage 的 slot 放回台面。
    const host = document.querySelector('#cy-play-stage')
    const body = host.querySelector('.st__body')
    const content = host.querySelector('.ds__stage,.oc__sheet')
    if (cardInline) content.remove()
    else body.appendChild(content)
    const sizes = Array.from(body.querySelectorAll('*'), n => [n, parseFloat(getComputedStyle(n).fontSize)])
    for (const [n, v] of sizes) n.style.fontSize = v * scale + 'px'
  }, { rows, scale, cardInline })
}

for (const [game, phase, selector] of [
  ['dailysign', '', '.ds__alt'], ['objectcard', 'cam', '.oc__shutter,.oc__link'], ['objectcard', 'taken', '.oc__go,.oc__round']
]) test(game + phase + ' 整屏按钮在可视区内能点到，结果出现后不穿透', async t => {
  const p = await open(t), bad = []
  for (const screen of screens) {
    await render(p, screen, game, phase)
    const controls = p.locator(selector)
    assert.equal(await controls.count(), game === 'objectcard' ? 2 : 1)
    for (const n of await controls.all()) await n.evaluate(e => e.scrollIntoView({ block: 'nearest' }))
    for (const r of await targets(p, selector)) {
      if (!r.hit || Math.min(r.width, r.height) < 44 || r.x < 0 || r.right > screen[0] ||
        r.y < 0 || r.bottom > screen[1] + 0.01) bad.push([screen, r])
    }
    await render(p, screen, game, phase, false, 'next')
    assert.ok((await targets(p, selector)).every(r => !r.hit))
  }
  assert.deepEqual(bad.slice(0, 2), [])
})

test('嵌入小票的空结果层不能拦截正文点击', async t => {
  const p = await open(t)
  await render(p, screens[0], 'dailysign', '', true)
  assert.equal(await p.locator('.st__body').evaluate(n => getComputedStyle(n).pointerEvents), 'none')
})
