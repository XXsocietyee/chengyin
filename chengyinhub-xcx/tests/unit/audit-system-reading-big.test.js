'use strict'
// AUDIT-SYSTEM(proto-parity-1208):设置卡「大字号」对齐原型 stop.js settings() + v4.css `.phone.big .ln{font-size:19.5px!important}`。
//  ① 游玩页首帧就从本机偏好读回大字号(原型 #ph.big 常驻页面根),不等打开背包;
//  ② 大字号规则压过各外观的正文字号(原型靠 !important,这里靠更具体的选择器),字号 = 19.5px ×750/390 = 37.5rpx。
const assert = require('node:assert/strict')
const test = require('node:test')
const fs = require('node:fs')
const path = require('node:path')
const ROOT = path.resolve(__dirname, '../..')
const rb = require('../../pages/play/utils/reading-big.js')

function store(init) {
  const m = Object.assign({}, init)
  return { getStorageSync: (k) => m[k], setStorageSync: (k, v) => { m[k] = v }, m }
}

test('读写同一个本机键;只认 true,读坏了当关', () => {
  assert.equal(rb.KEY, 'play.readingBig')
  assert.equal(rb.readReadingBig(store({ 'play.readingBig': true })), true)
  assert.equal(rb.readReadingBig(store({ 'play.readingBig': 'true' })), false)
  assert.equal(rb.readReadingBig(store({})), false)
  assert.equal(rb.readReadingBig({ getStorageSync() { throw new Error('x') } }), false)
  const s = store({})
  assert.equal(rb.writeReadingBig(true, s), true)
  assert.equal(s.m['play.readingBig'], true)
  assert.equal(rb.readReadingBig(s), true)
})

test('游玩页 onLoad 首帧带上 readingBig;开关走同一个写入', () => {
  const js = fs.readFileSync(path.join(ROOT, 'pages/play/index.js'), 'utf8')
  assert.match(js, /require\('\.\/utils\/reading-big\.js'\)/)
  assert.match(js, /reducedMotion: readReducedMotion\(\),\s*\n\s*readingBig: readReadingBig\(\),/)
  const bp = fs.readFileSync(path.join(ROOT, 'subpackagePass/play/utils/theme-backpack-ops.js'), 'utf8')
  assert.match(bp, /toggleReadingBig\(\) \{[\s\S]{0,120}writeReadingBig\(on\)/)
  const wxml = fs.readFileSync(path.join(ROOT, 'pages/play/index.wxml'), 'utf8').split('\n')[0]
  assert.match(wxml, /readingBig \? 'play--read-big' : ''/)
})

function specificity(sel) {
  const s = sel.replace(/:not\(([^)]*)\)/g, ' $1 ')
  return (s.match(/\.[\w-]+|\[[^\]]+\]|:[\w-]+/g) || []).length
}

test('大字号 37.5rpx,且比每条外观正文字号规则更具体', () => {
  const css = fs.readFileSync(path.join(ROOT, 'pages/play/proto-rows.wxss'), 'utf8')
  const m = css.match(/((?:\.play\.play--read-big[^{]*,\s*)*\.play\.play--read-big[^{,]*)\{\s*font-size:\s*37\.5rpx;/)
  assert.ok(m, '大字号规则在 proto-rows.wxss 里,字号 37.5rpx')
  const bigSels = m[1].split(',').map((x) => x.trim()).filter((x) => /chfull__para/.test(x))
  const top = Math.max(...bigSels.map(specificity))
  const page = fs.readFileSync(path.join(ROOT, 'pages/play/index.wxss'), 'utf8')
  const rules = page.match(/[^{}]*\.chfull__para(?::not\([^)]*\))?\s*\{[^}]*font-size[^}]*\}/g) || []
  assert.ok(rules.length >= 2)
  rules.forEach((r) => {
    r.split('{')[0].replace(/^[\s\S]*\*\//, '').split(',').map((x) => x.trim()).filter((x) => /\.chfull__para(:not\([^)]*\))?$/.test(x)).forEach((sel) => {
      assert.ok(top > specificity(sel), sel + ' 不得压过大字号')
    })
  })
})
