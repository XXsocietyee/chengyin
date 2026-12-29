const test = require('node:test'), assert = require('node:assert/strict')
require('../helpers/route-playthrough-page.js').installGlobals()
const { component } = require('../playrun/story-page/mount.js')
const map = require.resolve('../../components/cy/free-map/index.js').slice(0, -3)
async function run(actual) {
  const c = component(map, { tone: 'paper', scale: 16, center: { lat: 1, lng: 2 } })
  c._genIcons = async () => {}; c.up()
  const set = [], old = wx.createMapContext, raw = c.setData.bind(c)
  wx.createMapContext = () => ({ getScale: ({ success }) => success({ scale: actual }) })
  c.setData = (v, cb) => { if (v._scale) set.push(v._scale); raw(v, cb) }
  const wait = () => new Promise((r) => setTimeout(r, 5))
  for (let i = 0; i < 5; i++) { c.onUpdated({ currentTarget: { dataset: { generation: 0 } }, detail: {} }); if (i) await wait() }
  c.gone(); wx.createMapContext = old
  return set
}
test('用户缩放后不再被站卡纠偏逻辑强制拨回街区', async () => assert.deepEqual(await run(12.6), []))
test('比例对的不动', async () => assert.deepEqual(await run(16.02), []))
