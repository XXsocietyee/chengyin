'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const { resolve } = require('node:path')
const { createEnv } = require('../playrun/pet/lib/host')

function open(type, look, sky, reduced) {
  const env = createEnv({ root: resolve(__dirname, '../..') })
  const kit = { type }
  const shell = env.make('pages/playkit/components/playkit/index', { show: true, kit, modern: true, dice: reduced })
  const child = shell.self.selectComponent('cy-playkit-' + type)
  const stage = child.selectComponent('#cy-play-stage')
  shell.self.selectOwnerComponent = () => ({ data: { lookClass: 'look--' + look } })
  child.selectOwnerComponent = () => shell.self
  stage.selectOwnerComponent = () => child
  stage.renderer = sky ? 'skyline' : 'webview'
  stage.setData({ show: true, reducedMotion: reduced })
  const node = cls => stage.__i.find(n => n.at.class?.split(' ').includes(cls))[0]
  return { env, shell, child, stage, node }
}

function scrolling(node) {
  assert.equal(node.tag, 'scroll-view')
  assert.equal(node.at.enhanced, true)
  assert.equal(node.at['scroll-y'], true)
  assert.equal(node.at['show-scrollbar'], false)
}

for (const [i, look] of ['stardust', 'paper', 'survival', 'cyber'].entries()) {
  test('D10 ' + look + ' 只滚动超出宠物上方的部分，迟到的卡片重新让位', async () => {
    const reduced = i % 2 === 1
    const { env, shell, child, stage, node } = open('bingo', look, i < 2, reduced)
    const bottom = i < 2 ? 550 : 785.5
    // 只替代宿主没有的原生排版测量，棋盘和奖励行同受先前滚动影响。
    child.createSelectorQuery = () => {
      const selectors = []
      return {
        select(s) { selectors.push(s); return this },
        boundingClientRect() { return this },
        exec(cb) {
          assert.deepEqual(selectors, ['.gk', '.gres__t'])
          const top = -stage.data.resultLift
          cb([{ top }, { bottom: top + bottom }])
        },
      }
    }
    stage.setData({ verdict: 'win' })
    await env.clock.wait(50)
    const body = () => node('st__body')
    scrolling(body())
    if (!reduced) {
      assert.equal(body().at['scroll-top'], 0)
      assert.equal(body().at.style, '')
      await env.clock.wait(1400)
    }
    assert.equal(body().at['scroll-with-animation'], !reduced)
    const check = () => {
      const inset = stage.data.insetBottom + 68 + stage.data.paperHeight + 128
      assert.equal(body().at.style, 'bottom:' + inset + 'px')
      assert.equal(body().at['scroll-top'], Math.max(0, Math.ceil(bottom + inset - env.size.h)))
      assert.equal(stage.__i.find(n => n.at.catchtap === 'onResultTap').length, 1)
      const pets = stage.__i.find(n => n.tag === 'run-pet' && n.at.id === 'resultPet')
      assert.equal(pets.length, 1)
      assert.equal(pets[0].at.class, undefined)
      assert.equal(pets[0].at.style, undefined)
    }
    assert.equal(node('st__paper'), undefined)
    check()
    stage.setData({ couponIssued: true })
    await env.clock.wait(50)
    scrolling(node('st__paper'))
    assert.ok(stage.data.paperHeight > 0 && stage.data.paperHeight <= env.size.h * .48)
    check()
    stage.setData({ verdict: '' })
    assert.equal(body().at['scroll-top'], 0)
    assert.equal(body().at.style, '')
    shell.destroy()
  })
}

test('D03 D15 D17 整屏保留两层纵滚，阴影仅在对应玩法变化', async () => {
  for (const type of ['stopwatch', 'shout', 'typein']) {
    const { env, shell, stage, node } = open(type, 'stardust', true, true)
    await env.clock.wait(20) // 等宿主首次同步结束，再模拟本局回执
    stage.setData({ verdict: 'win', couponIssued: true })
    await env.clock.wait(50)
    scrolling(node('st__body'))
    scrolling(node('st__paper'))
    assert.ok(node('st--' + type))
    const css = stage.__i.css
    if (type === 'stopwatch') {
      assert.match(css, /\.st--stopwatch \.st__stack \.st__outcome \{ box-shadow: 0 5px 16px rgba\(0,0,0,\.12\)/)
    } else {
      assert.match(css, /\.st\.st--typein \.st__body, \.st\.st--shout \.st__body \{ --gk-sel-sh: none;/)
      assert.match(css, /\.st--shout\.st--lift \.st__body \{ --gk-hi: var\(--gk-card\)/)
    }
    shell.destroy()
  }
})
