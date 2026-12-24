'use strict'
// 护照里的路线卡：只有地图、路线和站，没有通关海报那半张黑底字
const test = require('node:test'), assert = require('node:assert/strict')
const comp = module.constructor.prototype._compile; let lost = false
module.constructor.prototype._compile = function (c, f) { return comp.call(this, /\/(pages|run-passport)\//.test(f) ? 'require.async = (id) => global.__get(id, require);' + c : c, f) }
global.__get = (id, req) => Promise.resolve().then(() => { if (lost && /route-still/.test(id)) throw new Error('没下到'); return req(id) })
const made = [], ctx = (cv) => new Proxy({}, { get: (o, k) => o[k] || (k === 'measureText' ? (t) => ({ width: [...t].length * 13 }) : k === 'createImageData' ? (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }) : (...a) => { cv.log.push([k, ...a]); return { addColorStop() {} } }), set: (o, k, v) => { o[k] = v; return true } })
global.wx = { getWindowInfo: () => ({ pixelRatio: 3, windowWidth: 390, windowHeight: 844 }), getDeviceInfo: () => ({ platform: 'ios' }), createOffscreenCanvas: ({ width, height }) => { const cv = { width, height, log: [], createImage: () => ({ set src(v) { setImmediate(() => this.onload()) } }) }; cv.getContext = () => ctx(cv); made.push(cv); return cv }, canvasToTempFilePath: (o) => o.success({ tempFilePath: 'card.jpg' }) }
const { cardOf } = require('../../../subpackagePass/run-passport/lib/card.js')
const page = { data: { dice: { look: 'survival', pal: 'default' }, nodes: [{ name: '甲', done: true }, { name: '乙', skipped: true }, { name: '丙', done: true }] }, _flyUnder: () => ({ far: { tiny: '/a.jpg' } }) }

test('只画路线和站：跳过的站不画，没有海报上的字，用完就放掉', async () => {
  assert.equal(await cardOf(page), 'card.jpg'); const [cv] = made, words = cv.log.filter((a) => a[0] === 'fillText').map((a) => String(a[1]))
  assert.deepEqual(words.filter((w) => /^[0-9]$/.test(w)), ['1', '2'], '跳过的站也画了'); assert.ok(words.includes('甲') && words.includes('丙')); assert.deepEqual(words.filter((w) => !['甲', '丙', '1', '2'].includes(w)), []); assert.equal(cv.width, 0)
})
test('没下到、一站都没有：回空，那一页不出', async () => {
  assert.equal(await cardOf({ ...page, data: { ...page.data, nodes: [] } }), ''); lost = true; assert.equal(await cardOf(page), '')
})
