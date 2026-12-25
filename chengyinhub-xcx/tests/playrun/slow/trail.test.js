'use strict'
// 只给真机对照：globalData.trail 设了才记，每一步同时进存储；没设一笔不写
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const store = {}, g = {}; global.getApp = () => ({ globalData: g }); global.wx = { setStorageSync: (k, v) => { store[k] = v }, getAccountInfoSync: () => ({ miniProgram: { envVersion: 'release' } }) }
const src = fs.readFileSync(path.join(__dirname, '../../../pages/play/utils/play-boot.js'), 'utf8'), steps = new Function('module', 'require', src + '\nreturn steps')({}, () => ({}))
test('记号', () => {
  const page = { data: {}, setData() { this.n = (this.n || 0) + 1 } }; steps(page)
  g.trailMark('back'); page.setData({ a: 1 }); assert.equal(store.cy_trail, undefined); assert.ok(page.n >= 1)
  g.trail = 1; g.trailMark('back'); page.setData({ quiz: 1, b: 2 }); g.trailMark('ink 发完'); page._playLeft = true
  assert.match(store.cy_trail.list, /^0 back\|\d+ 页面 quiz,b\|\d+ ink 发完$/)
})
setTimeout(() => process.exit(process.exitCode || 0), 1500).unref()
