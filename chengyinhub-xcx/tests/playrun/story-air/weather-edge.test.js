'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { page, style } = require('../m7-i/render.js')
const { FADE } = require('../../../pages/playrun/story/page-edges.js')

function render(look, h, top, patch = {}, sky = true) {
  const dice = { on: true, ready: true, scene: 'story', look, h, edge: { top, bottom: 149 }, ...patch }
  return page({ chapterFull: true, chapter: {}, chapterParas: [], chapterGate: {}, chrome: {}, quiz: {}, playKit: {},
    lookClass: 'look-dice look--' + look, lookOn: true, sky, dice }, 'chfull')
}

test('背包遮盖时只裁上沿，实测前后都落在原渐隐带中间', () => {
  const css = style()
  const rule = css.match(/\.bag-held \.chfull__scroll \{([^}]+)\}/)[1]
  assert.match(rule, /mask-image:\s*none/)
  const [, fallback, offset, cut] = rule.match(/clip-path:\s*inset\(calc\(var\(--rt,\s*calc\(([\d.]+)px - (\d+)px\)\) \+ (\d+)px\) 0 0\)/)
  const [, low, high] = css.match(/\.chfull\.is-proto \.chfull__scroll \{.*?transparent ([\d.]+)px, #000 ([\d.]+)px/)
  const [, range] = css.match(/transparent var\(--rt\), #000 calc\(var\(--rt\) \+ (\d+)px\)/)
  assert.equal(+fallback - +offset + +cut, (+low + +high) / 2)
  assert.equal(+cut, +range / 2)
})

test('四套阅读面共用固定画布淡字，雷雨和底图不跟着变暗', () => {
  const css = style(), masks = new Set()
  // 仅 Skyline 需要先挂全实遮罩，WebView 保留滚动区上沿渐隐。
  assert.equal(css.match(/--mask-full: url/g).length, 1)
  assert.match(css, /\.chfull\.is-proto\.is-edge \.chfull__scroll \{ -webkit-mask-image: linear-gradient/)
  assert.match(css, /\n\.play--sky \.chfull__stage \{ --mask-full: url\("data:image\/svg\+xml,[^"]+"\); mask-image: var\(--mask-full\); mask-size: 100% 100%; mask-repeat: no-repeat;/)
  assert.match(css, /\n\.chfull\.is-trim \.chfull__stage \{ mask-image: var\(--read-mask, var\(--mask-full\)\);/)
  assert.match(css, /\.ch-carol \.chfull__stage \{ mask-image: none;/)
  assert.equal(css.match(/var\(--read-mask/g).length, 1)
  assert.match(css, /\.chfull__edges \.chfull__edge \{ left: var\(--edge-inset, 0\); right: var\(--edge-inset, 0\); opacity: var\(--edge-strength, 1\)/)
  for (const look of ['survival', 'stardust', 'paper', 'cyber']) {
    for (const [height, top] of [[867, 144], [690, 112], [932, 196]]) {
      const html = render(look, height, top, { air: look === 'survival' ? { k: 'sky', flash: {} } : null })
      const svg = decodeURIComponent(/--read-mask:url\(&quot;data:image\/svg\+xml,(.*?)&quot;\)/.exec(html)[1])
      const h = 660
      masks.add(svg)
      // Skyline 需要明确的 SVG 画布，只有百分比宽高会把整张遮罩画成不透明。
      assert.match(svg, /viewBox='0 0 390 660' preserveAspectRatio='none'/)
      // 上下两段共享一张图。把组的平移还原到画布坐标，再核原来的四个端点。
      const dy = Number(/translate\(0 (-\d+)\)/.exec(svg)[1])
      const [, y1, y2] = /gradientUnits='userSpaceOnUse' x2='0' y1='(\d+)' y2='(\d+)'/.exec(svg)
      const depth = Number(/<rect y='100%' width='100%' height='(\d+)' fill='url\(#b\)'/.exec(svg)[1])
      assert.match(svg, /<rect width='100%' height='100%' fill='url\(#t\)'/)
      assert.match(svg, /id='b' x2='0' y2='1'/)
      const pos = [+y1 + dy, +y2 + dy, h + dy, h + dy + depth]
      const stops = Array.from(svg.matchAll(/<stop offset='([01])'(?: stop-opacity='([01])')?\/>/g),
        (m, i) => { assert.equal(+m[1], i % 2); return [pos[i], Number(m[2] ?? 1)] })
      assert.deepEqual(stops, [[0, 0], [FADE - 12, 1], [h - FADE, 1], [h, 0]])
      assert.match(html, /data-tag="view" class="chfull__edge chfull__edge--bottom" style="--edge:0px"/)
      const [, strength, inset] = /--edge-strength:([\d.]+);--edge-inset:([\d.]+)px/.exec(html)
      assert.ok(Number(strength) > 0 && Number(strength) <= 0.1)
      assert.equal(Number(inset), 58 * 390 / 750)
      if (look === 'survival') assert.equal(html.match(/data-tag="story-air"/g).length, 1)
    }
  }
  assert.equal(masks.size, 1)
})

test('只在掷骰故事里淡字，倒下期间不裁，测量不足时保留原收边', () => {
  for (const patch of [{ on: false }, { ready: false }, { edge: null }, { scene: 'quiz' }]) {
    assert.doesNotMatch(render('survival', 867, 144, patch), /--read-mask|--edge-strength/)
  }
  assert.doesNotMatch(render('survival', 867, 144, {}, false), /--read-mask|--edge-strength/)
  assert.doesNotMatch(render('survival', 212, 144), /--read-mask|--edge-strength/)
  assert.doesNotMatch(render('survival', 867, 144, { fall: 'down#3' }), /\bis-trim\b/)
})

test('雷暴只加深工具按钮的底，闪电间隙也不切换', () => {
  const storm = { air: { k: 'sky', flash: {} } }
  const tint = 'background-color:rgba(var(--lk-bg-rgb),.44)'
  const html = render('survival', 867, 144, storm)
  assert.equal(html.split(tint).length, 2)
  assert.ok(html.match(/<div [^>]*aria-label="游玩工具"[^>]*>/)[0].includes(tint))
  for (const patch of [{}, { air: { k: 'sky' } }, { ...storm, on: false }, { ...storm, scene: 'quiz' }]) {
    assert.ok(!render('survival', 867, 144, patch).includes(tint))
  }
  assert.ok(!render('survival', 867, 144, storm, false).includes(tint))
})
