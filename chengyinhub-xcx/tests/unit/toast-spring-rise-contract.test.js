'use strict'
// 轻提示上浮(2026-12-05,liquid-rebound 原型 §8):进场柔和弹簧档;收起不变;错误不回弹;减动效只淡。
const assert = require('node:assert/strict')
const test = require('node:test')
const fs = require('node:fs')
const path = require('node:path')
const css = fs.readFileSync(path.join(__dirname, '../../components/cy/toast/index.wxss'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
const rule = (sel) => {
  const m = new RegExp(sel.replace(/[.]/g, '\\.') + '\\s*\\{([^}]*)\\}').exec(css)
  assert.ok(m, '找不到 ' + sel)
  return m[1]
}

test('进场上浮走柔和弹簧;收起仍是 toast-out 加速离场', () => {
  assert.match(rule('.ct.ct--in'), /transform var\(--cy-motion-spring-soft\) var\(--cy-spring-soft\)/)
  assert.match(rule('.ct'), /transition: opacity var\(--cy-motion-toast-out\) var\(--cy-ease-accelerate\), transform var\(--cy-motion-toast-out\) var\(--cy-ease-accelerate\)/)
})

test('错误提示不回弹', () => {
  assert.doesNotMatch(rule('.ct.ct--error.ct--in'), /spring/)
})

test('减少动态效果:不位移,只 150ms 淡', () => {
  const r = rule('.ct.ct--reduced-motion.ct--in')
  assert.match(css, /\.ct\.ct--reduced-motion,\s*\.ct\.ct--reduced-motion\.ct--in \{ transform: translate\(-50%, 0\); transition: opacity var\(--cy-motion-crossfade\) linear; \}/)
  assert.doesNotMatch(r, /transform var/)
  assert.match(rule('.ct.ct--snack.ct--reduced-motion'), /transform: translate\(0, 0\)/)
})
