'use strict'
// 护照里的路线卡：上半截是这一局走过的路，不留空底；画不出路时卡照出
const test = require('node:test'), assert = require('node:assert/strict')
const comp = module.constructor.prototype._compile; let lost = false
module.constructor.prototype._compile = function (c, f) { return comp.call(this, f.includes('/pages/') ? 'require.async = (id) => global.__get(id, require);' + c : c, f) }
global.__get = (id, req) => Promise.resolve().then(() => { if (lost && /route-still/.test(id)) throw new Error('没下到'); return req(id) })
const made = [], ctx = (cv) => new Proxy({}, { get: (o, k) => o[k] || (k === 'measureText' ? (t) => ({ width: [...t].length * 13 }) : k === 'createImageData' ? (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }) : (...a) => { cv.log.push([k, ...a]); return { addColorStop() {} } }), set: (o, k, v) => { o[k] = v; return true } })
global.wx = { getWindowInfo: () => ({ pixelRatio: 3, windowWidth: 390, windowHeight: 844 }), getDeviceInfo: () => ({ platform: 'ios' }), createOffscreenCanvas: ({ width, height }) => { const cv = { width, height, log: [], createImage: () => ({ set src(v) { setImmediate(() => this.onload()) } }) }; cv.getContext = () => ctx(cv); made.push(cv); return cv }, canvasToTempFilePath: (o) => o.success({ tempFilePath: 'card.jpg' }) }
const { cardOf } = require('../../../pages/play/utils/dice-book.js'), { W, H } = require('../../../pages/playkit/utils/route-card.js')
const page = { data: { dice: { look: 'survival', pal: 'default' }, nodes: [{ name: '甲', done: true }, { name: '乙', skipped: true }, { name: '丙', done: true }] }, _flyUnder: () => ({ far: { tiny: '/a.jpg' } }), _routeCardReady: () => Promise.resolve(), _routeCardModel: () => ({ name: '样例' }), _routeCardExtras: () => Promise.resolve(['', '']) }

test('路线图铺在卡的底上，跳过的站不画，用完就放掉', async () => {
  assert.equal(await cardOf(page, { km: 2 }, ''), 'card.jpg')
  const put = made[0].log.find((a) => a[0] === 'drawImage'); assert.ok(put && put[1] === made[1], '卡底上没有路线图'); assert.deepEqual(put.slice(2), [0, 0, W, H])
  assert.equal(made[1].log.filter((a) => a[0] === 'fillText' && ['1', '2', '3'].includes(String(a[1]))).length, 2, '跳过的站也画了'); assert.equal(made[1].width, 0)
})
test('路线图没下到：卡照出，只是没有那张底', async () => {
  made.length = 0; lost = true; assert.equal(await cardOf(page, {}, ''), 'card.jpg'); assert.ok(!made[0].log.some((a) => a[0] === 'drawImage'))
})
