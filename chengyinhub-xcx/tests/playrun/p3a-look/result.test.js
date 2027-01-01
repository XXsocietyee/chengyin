'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { phone } = require('../feel/phone')
const { replay, missed, wrongRound } = require('./replay')
const { submitWrong } = require('./wrong')
const { run } = require('../m5-0/kits')
const { resetWindowCacheForTest } = require('../../../utils/nav-safe-area')

function mount(t, w, h, look, { kit, modern }) {
  const p = phone(16)
  t.after(() => { p.s?.detach(); p.free(); resetWindowCacheForTest() })
  t.mock.method(wx, 'getWindowInfo', () => ({
    windowWidth: w, windowHeight: h, screenHeight: h, statusBarHeight: 47,
    pixelRatio: 2, safeArea: { bottom: h - 34 }
  }))
  t.mock.method(wx, 'getMenuButtonBoundingClientRect', () => ({
    top: 51, bottom: 83, left: w - 94, right: w - 7, width: 87, height: 32
  }))
  resetWindowCacheForTest()
  p.kit = kit
  p.props = () => ({
    modern, show: true, look, pet: 'peng', pal: 'default', run: run(4),
    data: { kit: p.kit, from: [], hintOn: true }
  })
  p.s = p.env.mount('pages/playrun/components/q-shell', p.props(), {
    act: e => p.acts.push([p.now(), e.detail])
  })
  return p
}

// 用真实组件在 Java 的相邻两份回执间提交。这里只量画布外框，不把模拟的像素当证据。
for (const [w, h] of [[366, 814], [320, 712], [430, 932]]) {
  test('纸本 ' + w + ' 选对后，宠物画布整块留在继续按钮上方', async t => {
    const round = replay()
    const { pass } = round
    const p = mount(t, w, h, 'paper', round)
    await p.go(4000)
    assert.equal(p.s.data.q.modern, true)
    p.kid().onPick({ currentTarget: { dataset: { i: 2 } } })
    await p.go(650)
    assert.equal(p.asked(), undefined)
    p.s.onGo()
    await p.go(2000)
    assert.equal(p.asked()[1].payload.detail.optionId, pass.lastOptionId)
    assert.equal(pass.version, p.kit.version + 1)
    p.kit = pass
    p.s.setProps(p.props())
    await p.go(5400)
    const { st, view, f } = p.s.data
    assert.ok(st.read && st.ready && view.show)
    assert.equal(st.btn, '继续')
    assert.deepEqual([f.w, f.h], [w, h])
    const { move } = p.s.selectComponent('.qs__pet').data
    const [, y, scale] = move.match(/,([\d.]+)px\) rotate\(0deg\) scale\(([\d.]+)\)/)
    // run-pet 的画布高 205，变换原点在 191。
    const bottom = Number(y) + (205 - 191) * scale
    assert.ok(bottom <= f.goTop && bottom >= f.goTop - 24, JSON.stringify({ bottom, goTop: f.goTop }))
    console.log(w, { bottom, goTop: f.goTop })
  })

  for (const look of ['paper', 'stardust']) for (const kind of missed(look, w)) {
    test(look + ' ' + w + ' ' + kind + ' 整题提交后确实收到错误回执', async t => {
      const round = wrongRound(kind)
      const p = mount(t, w, h, look, round)
      await p.go(4000)
      await submitWrong(p, kind, round.wrong, p.go)
      const { detail } = p.asked()[1].payload
      if (kind === 'image') assert.equal(detail.optionId, round.miss.lastOptionId)
      else assert.deepEqual(detail, round.wrong)
      p.kit = round.miss
      p.s.setProps(p.props())
      await p.go(1900)
      assert.equal(p.s.data.receipt.seq, 1)
      assert.equal(p.s.data.receipt.ok, false)
      assert.notEqual(p.s.data.phase, 'judging')
    })
  }
}

test('默认多行答题气泡向左避开宠物，保持屏边留白', () => {
  const { web } = require('../../../pages/playrun/components/run-pet/bubble')
  const { LONG } = require('../../../pages/playrun/components/run-pet/demo')
  const { TALL } = require('../../../pages/playrun/components/run-pet/core')
  const { sizeOf } = require('../../../pages/playrun/components/run-pet/pets')
  for (const W of [366, 320, 430]) {
    const s = .92, x = W - 4 - 18 * (1 - s) - 75 * s
    const b = web(LONG, null, { W, H: 814, x, y: 715, s, safe: 34 })
    assert.ok(b.lines.length > 1 && b.left >= 12)
    assert.ok(b.left + b.w <= x - sizeOf('peng').half * TALL * s, JSON.stringify(b))
  }
})

test('360 宽答错大字气泡给实测字宽多留 4.5%', t => {
  const { web, setBig } = require('../../../pages/playrun/components/run-pet/bubble')
  setBig(1.3)
  t.after(() => setBig(1))
  const s = .9, W = 360, x = W - 4 - 18 * (1 - s) - 75 * s
  const b = web('风吹过树梢，树叶在空中轻轻地转了好几个圈。', null, { W, H: 780, x, y: 734, s, safe: 34 })
  assert.ok(b.left - (b.w - b.px - b.pr) * .045 >= 11.99, JSON.stringify(b))
})
