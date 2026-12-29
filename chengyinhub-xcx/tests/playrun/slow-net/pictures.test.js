'use strict'
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs')
const H = require('../../helpers/route-playthrough-page.js')
const RT = require('../m7-a/runtime.js')
const { createNetworkStatus } = require('../../../utils/network-status.js')
const street = require('../../../pages/playkit/utils/street-conditions-lazy.js')
const xml = file => fs.readFileSync(require.resolve('../../../pages/' + file + '.wxml'), 'utf8')
const fail = /binderror="(\w+)"/.exec(xml('playkit/components/story-pic/index'))[1]
const act = /<story-pic [^>]*bind:act="(\w+)"/.exec(xml('play/index'))[1]
const src = 'https://example.invalid/cover.jpg'

function mounted(look) {
  H.installGlobals()
  const app = getApp(), pending = [], stop = new Error('已订阅')
  global.getApp = () => app
  let signal, def
  const status = createNetworkStatus({ onNetworkStatusChange(fn) { signal = fn } })
  app.networkStatus = { subscribe(fn) { status.subscribe(fn); throw stop } }
  const p = H.makePage(H.loadPageConfig(), { topicId: 1 })
  Object.assign(p, street.methods(), { _skyBoot() {}, _enterNote() {}, _packSkyInit() {}, _routeCopyBack() {} })
  Object.assign(p.data, { lookOn: true, dice: { on: true, ready: true }, chapterParas: [{ kind: 'text', text: '测试' }] })
  p._runSessionScope = () => null
  assert.throws(() => p.onLoad({}), stop)
  const item = { kind: 'cover', url: src, pic: p._dicePicOf(1, src, '', { id: '1-cover' }) }
  p.data.chapterParas.push(item)
  const file = require.resolve('../../../pages/playkit/components/story-pic/index.js')
  global.Component = d => { def = d }
  delete require.cache[file]; require(file)
  const c = RT.make(def, { host: { createIntersectionObserver() { return { relativeToViewport() { return this }, observe() {}, disconnect() {} } } }, onEvent(name, detail) {
    if (name === 'act') p[act]({ detail, currentTarget: { dataset: { i: 1 } } })
  } })
  const set = p.setData
  p.setData = (x, cb) => { set.call(p, x); c.set({ data: item.pic, look }); if (cb) cb() }
  wx.getImageInfo = r => pending.push(r)
  c.set({ data: item.pic, look }); c.attach()
  signal({ isConnected: false })
  c[fail]()
  if (!item.pic.gone) c[fail]()
  assert.ok(item.pic.gone && c.data.fail)
  assert.equal(pending.length, 0)
  return { p, item, c, pending, online: () => signal({ isConnected: true }) }
}

for (const look of ['paper', 'cyber', 'survival', 'stardust']) {
  test(look + ' 章顶图断网折起，恢复后同一张原图加载成功才露出，重复联网不多取', () => {
    const { p, item, c, pending, online } = mounted(look)
    online(); online()
    assert.equal(pending.length, 1)
    assert.equal(pending[0].src, src)
    assert.ok(item.pic.gone)
    pending[0].success({ path: 'wxfile://tmp/cover.jpg' })
    assert.ok(!item.pic.gone && !c.data.fail && c.data.src)
    assert.equal(p.data.chapterParas[0].text, '测试')
    assert.ok(!p._dicePicOf(1, src, '', { id: '1-cover' }).gone)
    c.detach()
  })
}
test('联网后换章才收到旧图，不能覆盖下一章同一行', () => {
  const { p, pending, online, c } = mounted('paper')
  online()
  const next = { kind: 'cover', pic: { id: '2-cover', src: 'next.jpg' } }
  p.data.chapterParas[1] = next
  pending[0].success({ path: 'wxfile://tmp/cover.jpg' })
  assert.deepEqual(next.pic, { id: '2-cover', src: 'next.jpg' })
  c.detach()
})
