'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { phone } = require('../feel/phone')
const { replay } = require('./replay')
const { resetWindowCacheForTest } = require('../../../utils/nav-safe-area')
// 用真实组件在 Java 的相邻两份回执间提交。这里只量画布外框，不把模拟的像素当证据。
for (const [w, h] of [[366, 814], [320, 712], [430, 932]]) {
  test('纸本 ' + w + ' 选对后，宠物画布整块留在继续按钮上方', async t => {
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
    const { modern, kit, pass } = replay()
    p.open('choice', null, 'paper', { modern })
    p.kit = kit
    p.s.setProps(p.props())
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
}
