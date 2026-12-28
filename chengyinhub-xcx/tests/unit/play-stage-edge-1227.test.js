'use strict'

const assert = require('node:assert/strict')
const test = require('node:test')
const { readFileSync } = require('node:fs')
const { resolve } = require('node:path')
const { createEnv } = require('../playrun/pet/lib/host')
const { createPet, BOX } = require('../../pages/playrun/components/run-pet/core')
const { SIZE } = require('../../pages/playrun/components/run-pet/pets')

const root = resolve(__dirname, '../..')
const stageDir = 'pages/playkit/components/play-stage'
const css = readFileSync(resolve(root, stageDir, 'index.wxss'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
function rule(selector) {
  const block = css.split('}').find(b => b.trim().startsWith(selector + ' {'))
  assert.ok(block, selector)
  return Object.fromEntries(block.split('{')[1].split(';').filter(s => s.trim()).map(s => s.trim().split(/:\s*/)))
}

test('空反馈脚落按钮沿，有反馈落卡沿，五只宠物和减动均不压字', () => {
  const wxml = readFileSync(resolve(root, stageDir, 'index.wxml'), 'utf8')
  assert.match(wxml, /<run-pet id="resultPet" class="st__actor"/)
  const H = parseFloat(rule('.st__perch').height)
  const button = rule('.st__action')
  const buttonHeight = parseFloat(button.height)
  const gap = Number(rule('.st__stack').bottom.match(/\+ (\d+)px/)[1]) - buttonHeight
  const peek = Number(rule('.st__perch .st__pal--fail').transform.match(/translateY\((\d+)px\)/)[1])
  for (const [pet, size] of Object.entries(SIZE)) for (const reduced of [false, true]) {
    const view = {}
    const p = createPet({ W: 390, H, mode: 'quiz', pet, reduced, base: () => 0,
      onView: patch => Object.assign(view, patch), emit() {} })
    for (const card of [false, true]) {
      p.put({ x: 0, near: card ? .83 : 1 })
      const shift = parseFloat(rule(card ? '.st__actor' : '.st__stack--empty .st__actor').top)
      const scale = Number(view.move.match(/scale\(([\d.]+)\)/)[1])
      const box = p.box()
      const edge = H + (card ? 0 : gap)
      const clearance = edge - (box.bottom + shift - box.h / size.top * size.foot)
      assert.ok(clearance >= 0 && clearance < 5, String(clearance))
      const canvasEnd = box.bottom + shift + (BOX.h - BOX.y) * scale + (reduced ? 0 : peek)
      assert.ok(canvasEnd < edge + (buttonHeight - parseFloat(button['font-size'])) / 2)
    }
    p.stop()
  }
})

function mount(type, props = {}) {
  const env = createEnv({ root })
  const title = String(100 + type.length)
  const kit = { type, title, inputMode: 'keyboard' }
  const shell = env.make('pages/playkit/components/playkit/index', {
    show: true, modern: true, kit, shellHead: { lead: title }, ...props,
  })
  const child = shell.self.selectComponent('cy-playkit-' + type)
  const stage = child.selectComponent('#cy-play-stage')
  const hidden = new Set()
  const page = { data: { lookClass: '' }, animate: s => hidden.add(s), clearAnimation: s => hidden.delete(s) }
  shell.self.selectOwnerComponent = () => page
  child.selectOwnerComponent = () => shell.self
  stage.selectOwnerComponent = () => child
  stage.setData({ show: true })
  return { env, shell, child, stage, hidden, title }
}

test('猜词、猜数字、找东西、调音各保留主问题一次，收起后撤销页头处理', async () => {
  for (const type of ['hangman', 'estimate', 'hidden', 'mixer']) for (const dice of [false, true]) {
    const { env, shell, child, stage, hidden, title } = mount(type, { dice })
    await env.clock.wait(16)
    assert.equal(stage._shellHeadOf(stage), null)
    assert.equal(stage.data.head, null)
    assert.equal(child.__i.text().split(title).length, 2)
    assert.equal(hidden.has('.fx-story__kitq'), type === 'estimate')
    stage.setData({ show: false })
    assert.equal(hidden.size, 0)
    shell.destroy()
  }
})

test('内嵌和颂歌不干预故事标题', async () => {
  for (const props of [{ inline: true }, { carol: true }]) {
    const { env, shell, stage, hidden, title } = mount('estimate', props)
    await env.clock.wait(16)
    assert.equal(stage._shellHeadOf(stage).lead, title)
    assert.equal(hidden.size, 0)
    shell.destroy()
  }
})

test('九宫格和六面骰浅底深箭头，硬币深底白箭头', () => {
  const back = rule('.st.st--modern .st__back.cyb--at')
  assert.match(back['--cyb-bg'], /var\(--back-fill,/)
  assert.match(back['--cyb-ink'], /var\(--back-ink, #fff\)/)
  const light = rule('.st--bingo, .st--diceroll')
  assert.equal(light['--back-fill'], '#fff')
  assert.equal(light['--back-ink'], '#111114')
  assert.equal(rule('.st--coinflip')['--back-fill'], '#1f1f1f')
})
