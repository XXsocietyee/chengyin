'use strict'
// 进场和网页逐条对过的手感、时间：每条后面是网页 finale/web-final 的 proto/run/src 哪一行。画面在 artifacts-web/图 里并排看。
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), Module = require('node:module')
const X = path.join(__dirname, '../..'), E = path.join(X, 'subpackagePass/enter'), read = (f) => fs.readFileSync(path.join(X, f), 'utf8')
const run = require(path.join(E, 'run.js')), tick = async (n = 6) => { for (let i = 0; i < n; i += 1) await new Promise((f) => setImmediate(f)) }
const load = (file, fake) => { const m = new Module(file); m.filename = file; m.paths = []; const real = m.require.bind(m); m.require = (k) => fake[k] || real(k); m._compile(fs.readFileSync(file, 'utf8'), file); return m.exports }

/** 真的 wallet.js 备到前半那一步；cover 是取封面时手机给回的图，null 就是取不到 */
async function prepared(t, look, cover) {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] })
  const cv = () => ({ width: 1, height: 1, getContext: () => ({ drawImage() {}, getImageData: () => ({ data: new Uint8Array(32) }) }) }), was = [global.wx, global.getApp], kit = run.kit, asked = []; let got = null
  t.after(() => { [global.wx, global.getApp] = was; run.kit = kit })
  const node = { width: 1, height: 1, getContext: () => ({}), requestAnimationFrame() {}, createImage: () => ({ width: cover ? cover.width : 0, set src(v) { asked.push(v); setImmediate(() => (cover ? this.onload() : this.onerror())) } }) }
  global.getApp = () => ({ globalData: {} })
  global.wx = { getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844, pixelRatio: 2 }), createOffscreenCanvas: cv, createSelectorQuery: () => { const q = { in: () => q, select: () => ({ fields: () => q }), exec: (f) => f([{ node }]) }; return q } }
  run.kit = (k) => Object.assign({}, kit(k), { front: (o) => { got = o; return new Promise(() => {}) } })
  const W = load(path.join(E, 'wallet.js'), { './run.js': run, './stuff.js': { early() {}, palOf: () => 'default', stuff: async () => ({}) }, './page-shot.js': { MOST: 1365, shot: async () => ({ canvas: cv(), boxes: [{ id: 'card0', x: 0, y: 0, w: 1, h: 1 }] }) }, './ahead.js': { pack: async () => true, has: () => true, warm: async () => {} }, '../../utils/pet-choice.js': { current: () => 'peng' } })
  W.create({ data: { ticketList: [{ wKey: 'a', wEnter: look, wLook: '{}', ownerId: 1, wImg: 'https://x/a.jpg' }], currentSwiperTicket: 0, glassOn: true, glassWant: true, navTop: 0, navH: 0 }, _glass: { dpr: 2 }, setData(q, f) { Object.assign(this.data, q); if (f) f() } }).arm()
  for (let i = 0; i < 40 && !got; i += 1) { t.mock.timers.tick(100); await tick() }
  return { got, asked }
}
test('纸本：染卡纸、贴门扇用封面原图，不带票面上的字（fin/in-paper.js:273-275）', async (t) => { const { got, asked } = await prepared(t, 'PAPER', { width: 800 }); assert.deepEqual(asked, ['https://x/a.jpg']); assert.equal(got.art.width, 800) })
test('纸本：封面取不到照样备，那一套自己从票面上裁', async (t) => { const { got } = await prepared(t, 'PAPER', null); assert.equal(got.art, null) })
test('另外三套不多取一张封面', async (t) => { const { got, asked } = await prepared(t, 'CYBER', { width: 800 }); assert.deepEqual(asked, []); assert.equal(got.art, null) })
