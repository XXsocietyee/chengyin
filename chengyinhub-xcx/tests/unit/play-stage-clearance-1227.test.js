'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { resolve } = require('node:path')
const { BOX, createPet } = require('../../pages/playrun/components/run-pet/core')
const { SIZE } = require('../../pages/playrun/components/run-pet/pets')

const css = readFileSync(resolve(__dirname, '../../pages/playkit/components/play-stage/index.wxss'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
const rule = selector => {
  const block = css.split('}').find(s => s.trim().startsWith(selector + ' {'))
  assert.ok(block, selector)
  return Object.fromEntries(block.split('{')[1].split(';').filter(s => s.trim()).map(s => s.trim().split(/:\s*/)))
}

test('结果宠物与卡片在同一列，空反馈也为按钮留出安全间距', () => {
  const stack = rule('.st__stack')
  const action = rule('.st__action')
  const perch = rule('.st__perch')
  assert.equal(stack['flex-direction'], 'column')
  assert.equal(/\.st__stack--empty[^{]*\{[^}]*bottom:/.test(css), false)
  assert.notEqual(perch.overflow, 'hidden')
  for (const selector of ['.st__perch .st__pal', '.st__seat']) {
    const box = rule(selector)
    assert.equal(box.position, 'relative')
    assert.equal(box.height, '100%')
    assert.equal(box.top, undefined)
    assert.ok(!box.bottom || box.bottom === 'auto')
  }
  const offset = Number(stack.bottom.match(/\+ (\d+)px/)[1])
  const start = rule('.st__perch .st__pal--fail')
  const down = Number(start.transform.match(/translateY\((\d+)px\)/)[1])
  assert.equal(rule('.st__perch .st__pal--fail.st__pal--shown').transform, 'none')
  for (const [height, inset] of [[568, 44], [844, 44], [932, 58]]) {
    const button = height - inset - parseFloat(action.height)
    for (const card of [0, 72, Math.floor(height * .48)]) {
      const bottom = height - inset - offset - card
      assert.ok(button - bottom - down >= 8)
    }
  }
})

test('五只宠物的画布含脚下阴影，跳跃、探头与减动都在预留高度内', () => {
  const H = parseFloat(rule('.st__perch').height)
  assert.equal(Object.keys(SIZE).length, 5)
  for (const pet of Object.keys(SIZE)) for (const reduced of [false, true]) {
    let now = 0
    const view = {}
    const p = createPet({ W: 390, H, mode: 'quiz', pet, reduced, base: () => now,
      onView: patch => Object.assign(view, patch), emit() {} })
    for (const near of [1, .83]) {
      p.put({ x: 0, near })
      const [, y, scale] = view.move.match(/translate\([^,]+,([\d.]+)px\).*scale\(([\d.]+)\)/).map(Number)
      assert.ok(y - BOX.y * scale >= 0)
      assert.ok(y + (BOX.h - BOX.y) * scale <= H)
      for (const act of ['walk', 'cheer', 'sad']) {
        p.act(act)
        if (act === 'cheer' && !reduced) p.hop(3)
        for (let frame = 0; frame <= 32; frame++, now += 16) {
          p.step()
          const box = p.box()
          assert.ok(box.top >= 0 && box.bottom <= H)
        }
      }
    }
    p.stop()
  }
})
