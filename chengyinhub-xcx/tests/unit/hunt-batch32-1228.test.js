'use strict'
const test = require('node:test'), assert = require('node:assert/strict')
const fs = require('node:fs'), path = require('node:path')
const X = path.resolve(__dirname, '../..')

test('play-order _endLay: _chapterEndThen 早退未执行时不能误标 _endLaid=true', () => {
  const po = require(path.join(X, 'pages/play/utils/play-order.js'))
  let laid = false
  const ctx = {
    _playDisposed: false,
    _endLaid: false,
    _chapterReadCursor: null,
    data: { chRide: true, dice: { on: true }, carol: false, chapter: { id: 2 }, chapterGate: { show: true, endOnly: true } },
    _orderLeads: () => true,
    _leadHolds: () => false,
    setData(p) { Object.assign(this.data, p) },
    // Simulate after() returning early without clearing _chapterEndThen (e.g. chapter key changed / review opened)
    _chapterEndThen() { laid = false /* does NOT clear this._chapterEndThen */ },
  }
  po.methods._endLay.call(ctx)
  assert.equal(ctx._endLaid, false, '回调未真正执行时，_endLaid 必须保持 false，避免 _endGateOff 跳过铺页把玩家卡在旧章')
  assert.equal(laid, false)

  // Now simulate real after() executing and clearing this._chapterEndThen
  ctx._chapterEndThen = function realAfter() { this._chapterEndThen = null; laid = true }
  po.methods._endLay.call(ctx)
  assert.equal(ctx._endLaid, true, '回调真正执行并清掉 _chapterEndThen 后，_endLaid 才为 true')
  assert.equal(laid, true)
})

test('play-order _endLay: 回看旧章中（_chapterReadCursor 存在）不得提前铺下一章', () => {
  const po = require(path.join(X, 'pages/play/utils/play-order.js'))
  let ran = false
  const ctx = {
    _playDisposed: false,
    _endLaid: false,
    _chapterReadCursor: { chapterId: 1 },
    data: { chRide: true, dice: { on: true }, carol: false, chapter: { id: 2 }, chapterGate: { show: true, endOnly: true } },
    _orderLeads: () => true,
    _leadHolds: () => false,
    setData() {},
    _chapterEndThen() { this._chapterEndThen = null; ran = true },
  }
  po.methods._endLay.call(ctx)
  assert.equal(ran, false)
  assert.equal(ctx._endLaid, false)
})

test('run-stage _bookPoll: 后台 _away 与 wait=true 时不应继续轮询，且 _ring 接收实时 bookReady', () => {
  const js = fs.readFileSync(path.join(X, 'pages/playrun/components/run-stage/index.js'), 'utf8')
  assert.match(js, /this\._ring\(bookReady\)/, '_paint 应把刚算出的 bookReady 直接传给 _ring，避免读到旧 this.data.bookReady')
  assert.match(js, /if \(!this\._s \|\| this\._s\.scene !== 'passport' \|\| !this\._live \|\| this\._away\)/, '_bookPoll 回调必须检查 !this._away，后台立即停轮询')
})

test('pages/play _endGateOff: 防连点；队长还没放行的照旧先跑下一章那一步（它自己会挂等待屏），不许绕过去', () => {
  const js = fs.readFileSync(path.join(X, 'pages/play/index.js'), 'utf8'), at = js.indexOf('  _endGateOff() {'), body = js.slice(at, js.indexOf('\n  },', at))
  assert.match(body, /if \(this\._endGateOffBusy\) return;/)
  assert.match(body, /if \(!laid\) \{ if \(this\._chapterEndThen\) this\._chapterEndThen\(\);/)
  assert.doesNotMatch(body, /chapterGate\.held/)
})
