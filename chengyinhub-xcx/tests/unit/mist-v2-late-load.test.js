'use strict'
// 2026-12-09:迷雾代码首次下载未完成时就开走,载入后这一趟也要起雾;走完了才载入就不再补
const test = require('node:test')
const assert = require('node:assert/strict')
global.getApp = () => ({ globalData: { features: {} } })
const fs = require('node:fs')
const path = require('node:path')
let resolveLoad
// 小程序的 require.async 只在真机/DevTools 里有:按模块包装函数把带 async 的 require 传进去
function loadStub() {
  const file = path.join(__dirname, '../../pages/roam/mist-v2.js')
  const req = (p) => require(path.join(path.dirname(file), p))
  req.async = () => new Promise((r) => { resolveLoad = r })
  const mod = { exports: {} }
  new Function('require', 'module', 'exports', fs.readFileSync(file, 'utf8'))(req, mod, mod.exports)
  return mod.exports
}

function page(clock) {
  const started = []
  const p = Object.assign({ _clock: clock, data: {} }, loadStub().methods())
  return { p, started, glue: { methods: () => ({ _mistSync: () => true, _mistLoadHome() {}, _mistStart: (x) => started.push(x) }) } }
}

test('下载中开走,载入后用起点补开迷雾', async () => {
  const { p, started, glue } = page({})
  p._mistStart({ lat: 31.2, lng: 121.4 })
  resolveLoad(glue)
  await new Promise((r) => setImmediate(r))
  assert.deepEqual(started, [{ lat: 31.2, lng: 121.4 }])
  assert.equal(p._mistPending, null)
})

test('载入前这一趟已经结束:不再补开', async () => {
  const { p, started, glue } = page(null)
  p._mistStart({ lat: 31.2, lng: 121.4 })
  p._mistEnd()
  resolveLoad(glue)
  await new Promise((r) => setImmediate(r))
  assert.deepEqual(started, [])
})
