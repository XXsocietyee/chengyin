'use strict'
// 业主手机上挑出的几屏：封面的字和点阵、按钮的糊影、纸本顶栏、红印拿掉、慢网只留一条提示。
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const X = path.join(__dirname, '../../..'), read = (f) => fs.readFileSync(path.join(X, f), 'utf8')
const LC = require(path.join(X, 'pages/play/utils/look-colors.js'))
const FLIP = 'pages/playkit/components/chapter-flip/index'
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), hex = (c) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')
const ratio = (a, b) => { const [x, y] = [LC.luminance(a), LC.luminance(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05) }
const cover = (c, a, under) => hex(rgb(c).map((v, i) => v * a + rgb(under)[i] * (1 - a)))
const rule = (css, sel) => { const line = css.split('\n').find((l) => l.startsWith(sel + ' {')); assert.ok(line, '没有 ' + sel); return line }

test('第二章起的封面：字、按钮的字、点阵章号都 >= 7:1 / 4.5:1，底图再亮也一样', () => {
  const css = read(FLIP + '.wxss'), cap = rule(css, '.cf--dice .cf__cap'), a = +/rgba\(var\(--cap-rgb\), (\.\d+)\) 110rpx/.exec(cap)[1], dim = +/, (\.\d+)\)/.exec(rule(css, '.cf--gate.cf--dice .bd__scrim'))[1]
  assert.match(cap, /padding: 120rpx/, '最上面那行字在渐变走完以后')
  assert.match(rule(css, '.cf--dice .cf__ck, .cf--dice .cf__cd'), /color: inherit/)
  for (const style of ['STARDUST', 'PAPER', 'SURVIVAL', 'CYBER']) for (const palette of Object.keys(LC.LOOK_COLORS[style])) {
    const c = LC.colorsFor({ style, palette, dice: true }), at = style + ' ' + palette, fog = style === 'SURVIVAL', paper = style === 'PAPER'
    const under = paper ? [c.bg] : ['#ffffff', '#000000'], ink = fog ? '#F2F5F4' : c.ink   // 纸本门没有图，底下就是纸
    under.forEach((u) => assert.ok(ratio(ink, cover(fog ? '#0A1014' : c.bg, a, u)) >= 7, at + ' 字'))
    if (paper) assert.ok((palette === 'DEFAULT' ? ratio(c.bg, c.a) : ratio(c.bg, c.ink)) >= 7, at + ' 按钮')
    if (style === 'CYBER') { assert.ok(ratio('#0B0B0C', c.a) >= 7, at + ' 按钮'); assert.ok(ratio(c.a, cover(c.bg, dim, '#808080')) >= 4.5, at + ' 点阵') }
  }
})

test('开始阅读：停稳以后没有阴影、没有缩放，也只有一份', () => {
  const css = read(FLIP + '.wxss'), wxml = read(FLIP + '.wxml')
  assert.match(rule(css, '.cf--dice .cf__cap'), /text-shadow: none;/, '城市、末世的字影会传给按钮里的字')
  assert.match(css, /\.cf__cap\.is-in \.cf__go \{ opacity: 1; transform: none; \}/)
  assert.equal(wxml.split('>开始阅读<').length, 2)
})

test('只有开了掷骰的第二章起才换样子：开关从页面的外观带过来，规则都挂在 cf--dice 下', () => {
  const page = Object.assign({ data: {} }, require(path.join(X, 'pages/play/utils/play-fly.js')).methods())
  page._look = { style: 'CYBER', palette: 'DEFAULT' }; assert.equal(page._gateLook().dice, false)
  page._look.dice = true; assert.equal(page._gateLook().dice, true)
  const cls = /\{\{(look && look\.dice[^}]*)\}\}/.exec(read(FLIP + '.wxml'))[1], on = (look, first) => new Function('look', 'first', 'return ' + cls)(look, first)
  assert.equal(on({ dice: true }, false), 'cf--dice'); assert.equal(on({ dice: true }, true), '', '第一章照旧'); assert.equal(on({ dice: false }, false), ''); assert.equal(on(null, false), '')
  read(FLIP + '.wxss').split('\n').filter((l) => /--cap-rgb/.test(l)).forEach((l) => assert.match(l, /^\.cf--dice/))
})
