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
