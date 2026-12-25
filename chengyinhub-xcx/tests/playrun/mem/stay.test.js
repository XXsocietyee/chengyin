'use strict'
// 路线图走完停在看全程：护照要在它底下备。这时它只剩最后那一格，用不着的都得先还掉：传进显卡的原图、走路的几张宠物、站牌的草稿。
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path')
const { component, fast, sleep } = require('../story-page/mount.js'), { createBook } = require('./book.js'), { give } = require('./nodes.js')
const FILE = path.join(__dirname, '../../../pages/playkit/components/run-map/index'), W = 390, H = 844
fast()
const stops = Array.from({ length: 6 }, (_, i) => ({ name: '第' + (i + 1) + '站', pic: `/站${i + 1}.jpg`, lat: 0.001 + i * 0.0009, lng: 0.001 + (i % 3) * 0.0011 }))
const art = (names) => Object.fromEntries(names.map((k) => [k, { url: `/${k}.webp`, w: 360, h: 381 }]))
/** 走完停住，这一刻账上路线图占着的；再收拢，回收完还剩的 */
async function walk(look, names, reduced) {
  const was = global.wx, book = createBook(); global.wx = book.into({ getWindowInfo: () => ({ windowWidth: W, windowHeight: H, pixelRatio: 3 }) })
  const c = component(FILE, { look, reduced }), data = { name: '样例', stops, far: { src: '/远景.jpg', tiny: '/小.jpg' }, art: art(names) }, mine = () => book.list().filter((x) => /run-map/.test(x.by)), step = (s) => c.sent.some((e) => e[0] === 'act' && e[1].payload.step === s)
  try {
    give(c, FILE, book); c._live = true; c.setData({ show: true, data })
    for (let i = 0; i < 1500 && !c.sent.some((e) => e[0] === 'done'); i += 1) await sleep(5)
    assert.ok(c.sent.some((e) => e[0] === 'done'), '没走完'); const now = mine(); await sleep(80); const later = mine()
    c.setData({ data: { ...data, out: true } }); for (let i = 0; i < 1000 && !step('gone'); i += 1) await sleep(5)
    assert.ok(step('gone'), '没收拢'); return { now, later, left: mine(), used: [...new Set(book.used)] }
  } finally { c.gone(); global.wx = was }
}
const ALL = ['walkr', 'walkf', 'walkb', 'idle', 'cheer'], big = (l) => l.filter((x) => x.what === 'GL 贴图' && x.mb > 5)
for (const look of ['paper', 'cyber', 'stardust', 'survival']) for (const reduced of [false, true]) test(`${look}${reduced ? ' 减弱动态' : ''}：停住了只留最后那一格要的`, async () => {
  const { now, later, left, used } = await walk(look, ALL, reduced)
  for (const l of [now, later]) assert.deepEqual(l.filter((x) => x.what === '图').map((x) => x.size), [], '原图还占着')
  assert.ok(big(later).length <= 1, '走路的贴图还占着：' + big(later).map((x) => x.size)); assert.deepEqual(later.filter((x) => x.what === '离屏画布' && x.mb > 0.1).map((x) => x.size), [], '站牌的草稿还占着')
  assert.deepEqual(left, []); assert.deepEqual(used, [], '还掉的又拿来画了')
})
test('高兴那一张没下来：走路的留着顶上，不能停下来宠物就没了', async () => { const { later, used } = await walk('stardust', ['walkr', 'walkf'], false); assert.equal(later.filter((x) => x.what === 'GL 贴图' && x.size === '1365×1156').length, 2); assert.deepEqual(used, []) })
