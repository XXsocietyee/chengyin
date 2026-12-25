'use strict'
// 只给真机对照：globalData.trail 设了才记，每一步同时进存储；没设一笔不写
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const store = {}, g = {}; global.getApp = () => ({ globalData: g }); global.wx = { setStorageSync: (k, v) => { store[k] = v }, getAccountInfoSync: () => ({ miniProgram: { envVersion: 'release' } }) }
const src = fs.readFileSync(path.join(__dirname, '../../../pages/play/utils/play-boot.js'), 'utf8'), steps = new Function('module', 'require', src + '\nreturn steps')({}, () => ({}))
test('别处又换了 setData，一笔还是只记一遍', async () => {
  const page = { data: {}, setData() {} }; steps(page); g.trail = 1; g.trailMark('back')
  for (let i = 0; i < 3; i += 1) { const was = page.setData; page.setData = function (d, cb) { return was.call(this, d, cb) }; await new Promise((r) => setTimeout(r, 130)) }
  page.setData({ quiz: 1 }); page._playLeft = true; assert.equal(g.trailAt.filter((v) => v[1] === '页面 quiz').length, 1); g.trail = 0
})
test('记号', () => {
  delete store.cy_trail; delete g.trail
  const page = { data: {}, setData() { this.n = (this.n || 0) + 1 } }; steps(page)
  g.trailMark('back'); page.setData({ a: 1 }); assert.equal(store.cy_trail, undefined); assert.ok(page.n >= 1)
  g.trail = 1; g.trailMark('back'); page.setData({ quiz: 1, b: 2 }); g.trailMark('ink 发完'); page._playLeft = true
  assert.match(store.cy_trail.list, /^0 back\|\d+ 页面 quiz,b\|\d+ ink 发完$/)
})
setTimeout(() => process.exit(process.exitCode || 0), 1500).unref()
