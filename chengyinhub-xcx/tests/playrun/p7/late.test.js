'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { phone, FROM } = require('../feel/phone')
const { stage } = require('../../../pages/playrun/components/q-kit/stage')
const { shot } = require('../../../pages/playrun/components/q-kit/shot')

test('开场画布查询在题壳卸载后返回，不能把旧节点写回', async t => {
  const p = phone(16)
  t.after(p.free)
  p.open('image', FROM, 'paper', { modern: true })
  await p.go(17)
  assert.ok(p.trips.some(x => x[0] === 'query'))
  p.s.detach()
  await p.go(100)
  assert.ok(!p.s._canvasNode)
  assert.equal(p.live.size, 0)
})

test('同一题换尺寸后查询倒序到达，旧结果不能覆盖新节点', async t => {
  const p = phone(16)
  t.after(p.free)
  const { pickCanvas } = require('../../../pages/playrun/core/canvas')
  const queue = []
  const owner = { createSelectorQuery: () => ({
    select() { return this }, fields() { return this }, exec(f) { queue.push(f) }
  }) }
  const old = pickCanvas(owner, '.qi__cv--gl')
  const current = pickCanvas(owner, '.qi__cv--gl')
  const node = {}
  queue.pop()([{ node }])
  queue.pop()([{ node: {} }])
  assert.equal((await current).canvas, node)
  assert.equal(await old, null)
  assert.equal(owner._canvasNode, node)
})

test('在途成品图在 free 时作废，迟到或重复回执不能再改尺寸', async t => {
  const p = phone(16)
  t.after(p.free)
  const cv = wx.createOffscreenCanvas({})
  const st = stage(cv, { w: 50, h: 60 })
  let pending
  wx.canvasToTempFilePath = o => { pending = o }
  const result = shot(st, { x: 0, y: 0, w: 40, h: 40 })
  assert.ok(pending)
  st.free(true)
  assert.equal(pending.canvas.width, 1)
  Object.defineProperty(pending.canvas, 'height', { set() { assert.fail('已作废的截图还在写画布') } })
  pending.success({ tempFilePath: 'late.png' })
  pending.fail()
  assert.equal(await result, '')
  assert.equal(st.canvas, null)
})

test('导出同步抛错也要还离屏画布', async t => {
  const p = phone(16)
  t.after(p.free)
  const st = stage(wx.createOffscreenCanvas({}), { w: 50, h: 60 })
  wx.canvasToTempFilePath = () => { throw Error('平台导出异常') }
  assert.equal(await shot(st, { x: 0, y: 0, w: 40, h: 40 }), '')
  st.free(true)
  assert.equal(p.live.size, 0)
})
