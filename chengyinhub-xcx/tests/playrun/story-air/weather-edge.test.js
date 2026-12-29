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

test('四套阅读面按实测高度淡字，只在窄边复用底图，天气不重复挂载', () => {
  const css = style()
  // 真机不认后加的遮罩：没开始淡之前就得挂着一张全实的
  assert.match(css, /\n\.chfull__stage \{ --mask-full: url\("data:image\/svg\+xml,[^"]+"\); mask-image: var\(--mask-full\); mask-size: 100% 100%; mask-repeat: no-repeat;/)
  assert.match(css, /\n\.chfull\.is-trim \.chfull__stage \{ mask-image: var\(--read-mask, var\(--mask-full\)\);/)
  assert.match(css, /\.ch-carol \.chfull__stage \{ mask-image: none;/)
  assert.equal(css.match(/var\(--read-mask/g).length, 1)
  assert.match(css, /\.chfull__edges \.chfull__edge \{ left: var\(--edge-inset, 0\); right: var\(--edge-inset, 0\); opacity: var\(--edge-strength, 1\)/)
  for (const look of ['survival', 'stardust', 'paper', 'cyber']) {
    for (const [height, top] of [[867, 144], [690, 112], [932, 196]]) {
      const html = render(look, height, top, { air: look === 'survival' ? { k: 'sky', flash: {} } : null })
      assert.doesNotMatch(html, /--read-mask/)
      assert.match(html, /\bread-strips\b/)
      assert.match(css, /\.chfull\.read-strips \.chfull__stage, \.chfull\.read-strips\.is-proto \.chfull__scroll \{ -webkit-mask-image: none; mask-image: none;/)
      assert.match(css, /\.is-trim \.read-band \{ display: flex;/)
      const h = height - top - 12
      // 读窄条实际位置和 SVG。遮住正文的比例取反，换回原来正文坐标系的四个端点。
      const stops = []
      for (const side of ['top', 'bottom']) {
        const edge = html.split('class="read-band read-band--' + side + '" style="')[1].split('"')[0]
        assert.equal(edge, side === 'top' ? 'top:' + top + 'px' : 'bottom:0')
        const svg = decodeURIComponent(css.split('.read-band--' + side + ' { mask-image: url("data:image/svg+xml,')[1].split('"')[0])
        assert.match(svg, /viewBox='0 0 1 34' preserveAspectRatio='none'/)
        for (const m of svg.matchAll(/<stop offset='([^']+)' stop-opacity='([^']+)'\/>/g)) {
          const y = Math.round(Number(m[1]) * FADE) + (side === 'top' ? -12 : h - FADE)
          if (y >= 0) stops.push([y, 1 - Number(m[2])])
        }
      }
      assert.deepEqual(stops, [[0, 0], [FADE - 12, 1], [h - FADE, 1], [h, 0]])
      assert.match(html, /data-tag="view" class="chfull__edge chfull__edge--bottom" style="--edge:0px"/)
      const [, strength, inset] = /--edge-strength:([\d.]+);--edge-inset:([\d.]+)px/.exec(html)
      assert.ok(Number(strength) > 0 && Number(strength) <= 0.1)
      assert.equal(Number(inset), 58 * 390 / 750)
      if (look === 'survival') assert.equal(html.match(/data-tag="story-air"/g).length, 1)
    }
  }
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
