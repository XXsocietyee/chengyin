const test = require('node:test'), assert = require('node:assert/strict')
require('../helpers/route-playthrough-page.js').installGlobals()
const { component } = require('../playrun/story-page/mount.js')
const map = require.resolve('../../components/cy/free-map/index.js').slice(0, -3)
async function run(actual) {
  const c = component(map, { stopCard: 'arrival', tone: 'paper', scale: 16, center: { lat: 31, lng: 121 } })
  c._genIcons = async () => {}; c.up()
  const set = [], old = wx.createMapContext, raw = c.setData.bind(c)
  wx.createMapContext = () => ({ getScale: ({ success }) => success({ scale: actual }) })
  c.setData = (v, cb) => { if (v._scale) set.push(v._scale); raw(v, cb) }
  const wait = () => new Promise((r) => setTimeout(r, 5))
  for (let i = 0; i < 5; i++) { c.onUpdated({ currentTarget: { dataset: { generation: 0 } }, detail: {} }); if (i) await wait() }
  c.gone(); wx.createMapContext = old
  return set
}
test('真机没认比例：画完拨回街区，最多三次', async () => assert.deepEqual(await run(12.6), [17, 16, 17, 16, 17, 16]))
test('比例对的不动', async () => assert.deepEqual(await run(16.02), []))
