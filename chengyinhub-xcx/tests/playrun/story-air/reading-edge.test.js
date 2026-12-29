'use strict'
const test = require('node:test'), assert = require('node:assert/strict')
const { page, style } = require('../m7-i/render.js')
const { FADE } = require('../../../pages/playrun/story/page-edges.js')

function render(look, patch = {}, sky = true) {
  const dice = { on: true, ready: true, scene: 'story', look, h: 867, edge: { top: 144, bottom: 149 }, fall: '', ...patch }
  return page({ chapterFull: true, chapter: { name: '序章' }, chapterParas: [], chapterGate: {}, chrome: {}, quiz: {}, playKit: {},
    lookClass: 'look-dice look--' + look, lookOn: true, lookWorld: look !== 'cyber', sky, dice }, 'chfull')
}

test('四套顶栏只裁正文，倒下和盖住时还原整面，立起再裁', () => {
  for (const look of ['stardust', 'paper', 'survival', 'cyber']) {
    for (const fall of ['', 'up#2']) {
      const html = render(look, { fall, fly: {} })
      assert.match(html, /class="chfull [^"]*\bis-trim\b/)
      assert.match(html, /class="chfull__stage"[^>]*--rt:144px;--rb:0px/)
      assert.match(html, /data-tag="story-side"[^>]*top:var\(--clip-offset, 0px\)/)
      assert.equal(html.match(/data-tag="story-veil"/g).length, 1)
      assert.match(html, /data-tag="story-veil"[^>]*cover="true"/)
    }
    for (const patch of [{ fall: 'down#1' }, { veil: true }, { ready: false }, { on: false }, { edge: null }]) {
      assert.doesNotMatch(render(look, patch), /\bis-trim\b/)
    }
    assert.doesNotMatch(render(look, {}, false), /\bis-trim\b|chfull__edges/)
  }
})

test('收边从实测顶栏下方开始，最深处对齐裁口，滚动区高度和原点不变', () => {
  const css = style()
  const top = /\.chfull__edge--top \{([^}]+)\}/.exec(css)[1]
  assert.ok(top.includes('margin-top: var(--edge)') && top.includes('height: ' + FADE + 'px'))
  const peak = /rgba\(var\(--lk-bg-rgb\), 1\) (\d+)px/.exec(top)[1]
  assert.ok(+peak > 0 && +peak < FADE)
  assert.equal(top.match(/rgba\(var\(--lk-bg-rgb\), 0\)/g).length, 2)
  const stage = /\.chfull\.is-trim \.chfull__stage \{([^}]+)\}/.exec(css)[1]
  assert.ok(stage.includes('--clip-top: calc(var(--rt) + ' + peak + 'px)'))
  assert.ok(stage.includes('--clip-offset: calc(0px - var(--clip-top))'))
  assert.match(stage, /top: var\(--clip-top\); overflow: hidden/)
  assert.match(css, /\.chfull\.is-trim \.chfull__scroll \{[^}]*top: var\(--clip-offset\); height: calc\(100% \+ var\(--clip-top\)\)/)
  assert.match(css, /\.look--cyber \.chfull\.is-trim \.fx-story__hd \{ background: none;/)
})

test('从结局/护照/菜单回到已完成的 read 态时，正文顶边渐隐 --read-mask 与弱淡变量仍在（153/155）', () => {
  for (const look of ['stardust', 'paper', 'survival', 'cyber']) {
    const html = render(look, { scene: 'read', fall: '' })
    assert.match(html, /class="chfull [^"]*\bis-trim\b/)
    assert.match(html, /--read-mask:url\(&quot;data:image\/svg\+xml,/)
    assert.match(html, /--edge-strength:\.06;/)
    assert.match(html, /--edge-inset:[\d.]+px;/)
  }
})
