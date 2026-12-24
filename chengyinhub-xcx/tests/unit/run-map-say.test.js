'use strict'
// 路线图整屏是一张图，读屏只念 aria-label：先念主题名，再念走过的站。
const test = require('node:test'), assert = require('node:assert/strict')
const { trail } = require('../../pages/playrun/components/run-passport/model.js')

function said(data) {
  const was = global.Component
  let spec
  global.Component = (s) => { spec = s }
  const file = require.resolve('../../pages/playkit/components/run-map/index.js')
  delete require.cache[file]
  require(file)
  global.Component = was
  const map = Object.assign({ data: { look: 'stardust', data }, _live: true, setData(o) { Object.assign(this.data, o) } }, spec.methods)
  map._open()
  return map.data.say
}
const node = { done: true, name: '甲站', latitude: 1, longitude: 2 }

test('读屏先念主题名', () => {
  assert.equal(said(trail({ topicName: '样例主题', nodes: [node] }, () => ({}))), '样例主题，走过 甲站')
})
test('没有主题名就只念站', () => {
  assert.equal(said(trail({ nodes: [node] }, () => ({}))), '走过 甲站')
})
