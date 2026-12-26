'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { page } = require('../m7-i/render.js')
const { FX, cells } = require('../../../pages/playrun/story/ink.js')

const text = '风吹过窗边，纸页轻轻翻动。'
for (const [look, fx] of Object.entries(FX)) test(look + '：正文单层、读屏整句，完成卡不教滑动', () => {
  const chars = cells({ fx, chars: Array.from(text, (ch, i) => ({ ch, i })) }, text, look, 1)
  for (const sky of [true, false]) for (const reducedMotion of [false, true]) {
    const row = { i: 0, kind: 'text', text, fx, in: true }
    if (!reducedMotion) Object.assign(row, { ink: look, chars })
    const render = () => page({
      chapterFull: true, chapter: {}, chapterGate: {}, chrome: {}, quiz: {}, playKit: {},
      sky, reducedMotion, lookOn: true, dice: { on: true, ready: true, look },
      sheet: { node: { name: '合成场景' } }, flowHold: 130, paraLimit: 16,
      chapterParas: [row, { i: 1, kind: 'kit' }],
    }, 'chfull')
    const html = render()
    assert.match(html, /scroll-y="true"/)
    assert.match(html, /aria-label="合成场景，已完成"/)
    assert.doesNotMatch(html, /下滑|上滑|拖拽|拖动|ik__w/)
    if (!reducedMotion) {
      const ink = html.match(/class="ik ik--\w+" aria-hidden="true">([\s\S]*?)<span data-tag="text" class="tfx__sr">/)
      assert.ok(ink)
      assert.equal(ink[1].replace(/<[^>]+>/g, ''), text)
      assert.deepEqual([...ink[1].matchAll(/class="ik__c" style="transition-delay:(\d+)ms"/g)].map(m => Number(m[1])), chars.map(c => c.t))
      assert.equal(html.split('class="tfx__sr">' + text + '</span>').length, 2)
    }
    row.chars = null
    const settled = render()
    assert.doesNotMatch(settled, /ik__|tfx__sr/)
    assert.equal(settled.split(text).length, 2)
  }
})
