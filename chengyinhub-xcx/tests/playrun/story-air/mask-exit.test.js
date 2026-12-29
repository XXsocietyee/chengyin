'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { page } = require('../m7-i/render')
const H = require('../../helpers/route-playthrough-page')
const xml = require('node:fs').readFileSync(H.WXML, 'utf8')
const confirm = xml.match(/<proto-pop [^>]*leavePop\.show[^>]*bind:action="(\w+)"/)[1]
for (const way of ['确认', '直接']) for (const gone of [false, true]) test(way + '退页先解除阅读遮罩，回执后一帧' + (gone ? '若已卸载不重复退' : '才导航'), t => {
  H.installGlobals()
  const p = H.makePage(H.loadPageConfig(), { topicId: 1 })
  Object.assign(p.data, { chapterFull: true, sky: true, lookOn: true, leavePop: { show: true },
    dice: { on: true, ready: true, scene: 'story', h: 844, edge: { top: 144, bottom: 149 } } })
  let painted, back = 0
  const set = p.setData
  p.setData = (patch, cb) => { set(patch); if (patch['leavePop.leaving']) painted = cb }
  globalThis.wx.navigateBack = () => { back++ }
  globalThis.getCurrentPages = () => [{}, p]
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const stage = () => page(p.data, 'chfull').match(/class="chfull__stage"[^>]+/)[0]
  assert.doesNotMatch(stage(), /mask-image:none/)
  if (way === '确认') p[confirm]({ detail: { value: 1 } })
  else p.goBackDetail()
  assert.equal(p.data.leavePop.show, false)
  assert.match(stage(), /mask-image:none/)
  assert.equal(back, 0)
  t.mock.timers.tick(40)
  assert.equal(back, 0)
  painted()
  t.mock.timers.tick(16)
  assert.equal(back, 0)
  if (gone) p._playLeft = true
  t.mock.timers.tick(1)
  assert.equal(back, gone ? 0 : 1)
})

test('普通主题和圣诞退页照旧当场走', () => {
  for (const patch of [{ dice: { on: false } }, { carol: true, dice: { on: true } }]) {
    H.installGlobals()
    const p = H.makePage(H.loadPageConfig(), { topicId: 1 })
    Object.assign(p.data, { chapterFull: true, sky: true }, patch)
    let back = 0
    globalThis.wx.navigateBack = () => { back++ }
    globalThis.getCurrentPages = () => [{}, p]
    p.goBackDetail()
    assert.equal(back, 1)
    assert.equal(!!p.data.leavePop.leaving, false)
  }
})
