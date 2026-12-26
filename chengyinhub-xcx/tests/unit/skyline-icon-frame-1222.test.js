'use strict'
/* 业主 z46 iPhone Skyline:所有图标外一圈方框。DevTools Skyline 复现并排查(docs/delivery/skyline-evidence/sky-c-1222-icon-frame.md):
 * 填色区四边抗锯齿像素不受遮罩。Skyline 取色改成居中 92% 纯色渐变;WebView 由紧随的 @supports(Skyline 整块丢弃)还原 background-color(78 枚 × 4 档逐像素一致)。 */
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const path = require('path')
const read = (p) => fs.readFileSync(path.join(__dirname, '../..', p), 'utf8')
const css = () => read('components/cy/icon/index.wxss').replace(/\/\*[\s\S]*?\*\//g, '')

test('Skyline 取色是居中 92% 纯色渐变,WebView 由文件末 @supports 还原 background-color', () => {
  const s = css()
  const before = s.match(/\.cyi::before \{[^}]*\}/)[0]
  assert.doesNotMatch(before, /background-color/)
  assert.match(before, /background-image: linear-gradient\(currentColor, currentColor\); background-repeat: no-repeat; background-position: center; background-size: 92% 92%;/)
  assert.match(before, /-webkit-mask-image: var\(--cyi-m\); -webkit-mask-repeat: no-repeat; -webkit-mask-position: center; -webkit-mask-size: contain;/)
  assert.ok(s.trim().endsWith('@supports (display: block) { .cyi::before { background-image: none; background-color: currentColor; } }'), '还原写在最后')
})

test('字形贴边的图标照旧铺满(92% 会削笔画)', () => {
  const s = css()
  assert.match(s, /\.cyi--copy::before, \.cyi--qr-scan::before, \.cyi--repost::before, \.cyi--scallop::before, \.cyi--trash-2::before \{ background-size: 100% 100%; \}/)
  assert.match(s, /\.cyi--filter-lines::before \{ background-size: 100% 92%; \}/)
})

test('filter-lines:Skyline 用正方取景,WebView 原图在 @supports 里', () => {
  const icons = read('components/cy/icon/icons.wxss')
  // 按解码后的 SVG 认,不绑百分号转义写法
  const decoded = icons.replace(/data:image\/svg\+xml,([^"]*)/g, (m, u) => 'data:image/svg+xml,' + decodeURIComponent(u).replace(/'/g, '&apos;'))
  const sky = decoded.indexOf(".cyi--filter-lines { --cyi-m: url(\"data:image/svg+xml,<svg overflow=&apos;visible&apos; viewBox=&apos;0 -2 18 18&apos;")
  const wv = decoded.indexOf("@supports (display: block) { .cyi--filter-lines { --cyi-m: url(\"data:image/svg+xml,<svg preserveAspectRatio=&apos;none&apos;")
  assert.ok(sky >= 0 && wv > sky)
  assert.match(read('scripts/ds-build-icons.py'), /SKY_SQUARE = \{/)
})
