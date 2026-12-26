'use strict'
// 支线那几行、下一章的名字：手机（Skyline）上只问位置，带着字样问要等满一秒才回；普通页面照旧问字样
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const { X } = require('../story-page/kit.js'), { component } = require('../story-page/mount.js')
const SIDE = path.join(X, 'pages/playrun/components/story-side')

function side(renderer, look, take) {
  const asked = [], acts = [], c = component(path.join(SIDE, 'index'), { show: false, look, pal: 'default', reduced: false, data: null })
  global.wx = global.wx || {}; global.wx.getWindowInfo = () => ({ windowWidth: 390, windowHeight: 844 })
  c.renderer = renderer
  c.createSelectorQuery = () => { let f, many; const q = { select: () => q, selectAll: () => { many = true; return q }, fields: (o, g) => { asked.push(o); f = g; return q }, exec: () => { const r = { left: 30, top: 400, width: 330, height: 35, ...(asked[asked.length - 1].computedStyle ? { fontSize: '24px', lineHeight: '40px', letterSpacing: '1px', fontWeight: '700', color: '#abc' } : null) }; f(many ? [r] : r) } }; return q }
  c.setData({ lk: look, ps: [{ k: 0, t: '门还开着' }], m: { way: { kind: 'next' } }, take: take || null })
  c.on.act = (e) => acts.push(e.detail)
  return { c, asked, acts }
}

test('手机上只问位置，字号行高照样式表', async () => {
  const css = fs.readFileSync(path.join(SIDE, 'index.wxss'), 'utf8')
  assert.match(css, /\.sd__p \{[^}]*font-size: 31rpx; line-height: 1\.9;/); assert.match(css, /\.sd--paper \.sd__p \{[^}]*font-size: 35rpx; line-height: 1\.95; letter-spacing: \.02em/); assert.match(css, /\.sd__title \{[^}]*font-size: 46rpx/)
  for (const [look, fs0, lh, ls, a] of [['stardust', 31, 1.9, 0, 0.86], ['paper', 35, 1.95, 0.02, 1], ['survival', 31, 1.9, 0.02, 0.86], ['cyber', 31, 1.9, 0.02, 0.86]]) {
    const w = side('skyline', look), [q] = await w.c.lines(), z = fs0 * 390 / 750
    assert.equal(w.asked.length, 1); assert.equal(w.asked[0].computedStyle, undefined, look + ' 又带着字样问了')
    assert.deepEqual([q.text, q.x, q.y, q.w, q.h, q.a], ['门还开着', 30, 400, 330, 35, a])
    assert.ok(Math.abs(q.z - z) < 0.01 && Math.abs(q.lh - z * lh) < 0.01 && Math.abs(q.ls - z * ls) < 0.01, look)
  }
})

test('点下一章：手机上只问位置；结局那个名字用页面自己定的字号', () => {
  const at = (take) => { const w = side('skyline', 'stardust', take); w.c._leave(); assert.equal(w.asked[0].computedStyle, undefined); return w.acts[0].payload.from }
  assert.ok(Math.abs(at().fs - 46 * 390 / 750) < 0.01); assert.equal(at({ show: '终', fs: 40, lh: 50 }).fs, 40)
})

test('普通页面照旧', async () => {
  const w = side('webview', 'stardust'), [q] = await w.c.lines()
  assert.ok(w.asked[0].computedStyle); assert.deepEqual([q.z, q.lh, q.ls, q.weight, q.col, q.a], [24, 40, 1, '700', '#abc', 1])
  w.c._leave(); assert.equal(w.acts[0].payload.from.fs, 24)
})

// 章底量到的是当前窗口，旧接口只补缺少的尺寸。
test('窗口返回空值时，章名与正文仍按可用宽度换算，收下的位置有效', async t => {
  const saved = global.wx
  global.wx = {}
  t.after(() => { global.wx = saved })
  const { takeAt } = require(path.join(SIDE, 'model.js'))
  for (const [info, old, width, height] of [
    [{ windowWidth: 390, windowHeight: 844 }, { windowWidth: 320, windowHeight: 640 }, 390, 844],
    [undefined, { windowWidth: 420, windowHeight: 900 }, 420, 900],
    [{}, { windowWidth: 320, windowHeight: 640 }, 320, 640],
    [{ windowWidth: 410 }, { windowWidth: 360, windowHeight: 780 }, 410, 780],
    [{ windowHeight: 800 }, { windowWidth: 360, windowHeight: 720 }, 360, 800],
    [null, { windowWidth: 430, windowHeight: 930 }, 430, 930],
    [{}, undefined, 375, 844],
  ]) {
    const { c, acts } = side('skyline', 'paper')
    if (info === null) delete wx.getWindowInfo
    else wx.getWindowInfo = () => info
    let reads = 0
    wx.getSystemInfoSync = old && (() => { reads++; return old })
    c._leave()
    assert.equal(acts.length, 1)
    assert.equal(acts[0].payload.from.fs, 46 * width / 750)
    assert.equal((await c.lines())[0].z, 35 * width / 750)
    if (info && info.windowWidth) assert.equal(reads, 0)
    const title = '收下' + '纸页'.repeat(7)
    const take = c._takeAt(title)
    assert.ok(Number.isFinite(take.base))
    assert.deepEqual(take, takeAt(title, old ? width : 390, height))
    if (info && info.windowWidth && info.windowHeight) assert.equal(reads, 0)
  }
})

// 用真实的章名交接逻辑，固定时钟等两次测量。
test('窗口信息为空时用旧接口的高度判断章名可见和落点', t => {
  const saved = global.wx
  global.wx = {}
  t.after(() => { global.wx = saved })
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1000 })
  const { methods } = require('../../../pages/playrun/story/way.js')
  const { c, acts } = side('skyline', 'stardust')
  wx.getWindowInfo = () => undefined
  wx.getSystemInfoSync = () => ({ windowWidth: 420, windowHeight: 900 })
  c._leave()
  let entered = 0
  const p = {
    ...methods({ trail: { gapBefore: () => null }, resume: { read: () => ({}), patch() {} } }),
    data: { chapterFull: true, chapter: { id: 2 }, dice: { on: true, way: { way: { title: '纸页' } } } },
    _chapterTrailNext: { id: 3 },
    _runSessionScope() {},
    setData(d) { this.data.dice.fly = d['dice.fly'] },
    continueChapterStory() { this.data.chapter.id = 3; entered++ },
    createSelectorQuery() {
      return { select() { return this }, boundingClientRect(f) { this.read = f; return this },
        exec() { this.read({ left: 30, top: 160, height: 32 }) } }
    },
  }
  // 820 超出默认可见区，只有用到旧接口的 900 高才会飞。
  p._wayGo({ ...acts[0].payload.from, y: 820 })
  assert.equal(entered, 1)
  for (let i = 0; i < 2; i++) t.mock.timers.tick(40)
  assert.deepEqual(p.data.dice.fly.fly.to, { x: 30, y: 160 })
  t.mock.timers.tick(800)
  assert.equal(p.data.dice.fly, null)
})
