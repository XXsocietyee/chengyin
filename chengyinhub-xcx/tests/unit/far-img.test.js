/* 搬到线上的图:取到、取慢、取不到三种,都不许露空洞(utils/far-img.js) */
const test = require('node:test')
const assert = require('node:assert/strict')

const FILE = require.resolve('../../utils/far-img.js')
const URL = 'https://example.invalid/a.png'

function setup(t, wx) {
  const old = global.wx
  global.wx = wx
  delete require.cache[FILE]
  t.after(() => { global.wx = old; delete require.cache[FILE] })
  const page = { data: { far: {} }, sets: 0, setData(p) { this.sets += 1; for (const k of Object.keys(p)) this.data.far[k.replace(/^far\./, '')] = p[k] } }
  return { far: require(FILE), page }
}

test('取到:显示本机那份;同一张只取一次,后来的页面直接拿到', (t) => {
  const asked = []
  const { far, page } = setup(t, { getImageInfo: (o) => { asked.push(o.src); o.success({ path: 'http://tmp/a.png' }) } })
  far.fill(page, { free: URL })
  assert.equal(page.data.far.free, 'http://tmp/a.png')
  far.fill(page, { free: URL })
  assert.equal(far.now(URL), 'http://tmp/a.png')
  assert.deepEqual(asked, [URL])
})

test('取慢:没取完以前不写地址,占位垫着;两处同时要也只取一次;离开页面后不再写', (t) => {
  const asked = []
  const { far, page } = setup(t, { getImageInfo: (o) => asked.push(o) })
  const gone = { data: { far: {} }, setData() { throw new Error('页面已经关了') } }
  far.fill(page, { free: URL })
  far.fill(gone, { free: URL })
  assert.equal(page.data.far.free, undefined)
  assert.equal(far.now(URL), URL, '等不了的地方先给线上地址')
  assert.equal(asked.length, 1)
  gone._unloaded = true
  asked[0].success({ path: 'wxfile://a.png' })
  assert.equal(page.data.far.free, 'wxfile://a.png')
  assert.equal(page.sets, 1)
})

test('取不到:给回线上地址让图片自己再试,下次打开再取一遍', (t) => {
  let n = 0
  const { far, page } = setup(t, { getImageInfo: (o) => { n += 1; o.fail({ errMsg: 'getImageInfo:fail' }) } })
  far.fill(page, { free: URL })
  assert.equal(page.data.far.free, URL)
  far.fill(page, { free: URL })
  assert.equal(n, 2)
})

test('没有取图接口的环境照样给出地址', (t) => {
  const { far, page } = setup(t, {})
  far.fill(page, { free: URL })
  assert.equal(page.data.far.free, URL)
})
