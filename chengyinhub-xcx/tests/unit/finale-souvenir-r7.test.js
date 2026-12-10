'use strict'
/* proto/finale-r7(REVIEW-r7-states 第 7 条):通关页在开发者工具里 5 条线都是空白。
 * 根因:开发者工具把组件属性里的空数组传成 {},_showSouvenir 里 (c.photos || []).slice 抛错,ready() 中断,纪念卡从没挂上。
 * 这里用假 Component / wx 跑真组件的 ready → _finale → _showSouvenir,并核对纪念卡数据与原型 finale.js 同口径。 */
const assert = require('node:assert/strict')
const { zhSource } = require('../helpers/i18n-zh-source.js')
const test = require('node:test')
const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.resolve(__dirname, '../..')
const { buildFinale } = require('../../pages/play/utils/chapter-flip-data.js')

function mountFinale(props) {
  const ctx = new Proxy({}, { get: (t, k) => (k === 'createImageData' || k === 'getImageData' ? (w, h) => ({ data: new Uint8ClampedArray((w || 4) * (h || 4) * 4) })
    : k === 'measureText' ? () => ({ width: 10 }) : /Gradient|Pattern/.test(String(k)) ? () => ({ addColorStop() {} }) : () => {}), set: () => true })
  const canvas = () => ({ width: 0, height: 0, getContext: () => ctx, createImage: () => ({}), requestAnimationFrame: () => 0, cancelAnimationFrame() {} })
  const timers = []
  const saved = { Component: global.Component, wx: global.wx, setTimeout: global.setTimeout }
  let def
  global.Component = (d) => { def = d }
  global.wx = new Proxy({ getWindowInfo: () => ({ pixelRatio: 2 }), createOffscreenCanvas: canvas }, { get: (t, k) => (k in t ? t[k] : () => {}) })
  const file = require.resolve('../../pages/playkit/components/chapter-flip/index.js')
  delete require.cache[file]
  try { require(file) } finally { global.Component = saved.Component }
  const data = JSON.parse(JSON.stringify(def.data))
  Object.keys(def.properties).forEach((k) => { data[k] = k in props ? props[k] : def.properties[k].value })
  const inst = Object.assign({ data }, def.methods)
  inst.setData = function (o, cb) { Object.keys(o).forEach((k) => { this.data[k] = o[k] }); if (cb) timers.push(cb) }
  inst.triggerEvent = () => {}
  inst.createSelectorQuery = () => ({ select: () => ({ fields: () => ({ exec: (cb) => timers.push(() => cb([{ node: canvas(), width: 390, height: 844 }])) }) }) })
  inst._at = (fn) => timers.push(fn)
  inst._loop = () => {}
  def.lifetimes.attached.call(inst)
  def.lifetimes.ready.call(inst)
  for (let i = 0; i < 50 && timers.length; i++) timers.shift()()
  global.wx = saved.wx
  return inst
}
/** 开发者工具实测:属性里的空数组到组件里变成 {} */
const devtools = (o) => JSON.parse(JSON.stringify(o), (k, v) => (Array.isArray(v) && !v.length ? {} : v))

test('通关纪念卡:空数组被传成 {} 时仍挂上卡、出按钮(原来整页空白)', () => {
  for (const style of ['STARDUST', 'PAPER', 'SURVIVAL', 'CYBER']) {
    const flip = buildFinale({ cards: [{ id: 1, title: '解放北路 80 号' }], nodes: [], topicName: '迟到情书', achievements: [], keeps: [] })
    const c = mountFinale({ mode: 'finale', faces: devtools(flip.faces), info: devtools(flip.info), card: devtools(flip.card), look: { style } })
    assert.ok(c.data.souvenir, style + ' souvenir')
    assert.equal(c.data.souvenirOn, true, style)
    assert.equal(c.data.souvenirIn, true, style)
    assert.equal(c.data.cta, true, style)
    assert.deepEqual(c.data.souvenir.photos, [])
  }
})

test('纪念卡数据同原型 finale.js:城市 · 日期 / 结局名 / 印记 + 主题 id 编号 / 站 · 公里 · 分钟 · 一次答对 / 收下……', () => {
  const f = buildFinale({ cards: [{ id: 1, title: '一' }], nodes: [{}, {}, {}], topicId: '9913301', topicName: '迟到情书', city: '天津', km: '0.62', minutes: 0.2, right: 2,
    ending: '结局 · 卷 012 永存', take: '收下这封终于送到的信', mark: '邮戳', date: new Date(2026, 11, 8) })
  assert.equal(f.card.kicker, '天津 · 2026.12.08')
  assert.equal(f.card.ending, '卷 012 永存')
  assert.equal(f.card.no, '邮戳 6402')   // 原型截图同值
  assert.equal(f.card.take, '收下这封终于送到的信')
  assert.deepEqual(f.card.stats, [{ v: '3', k: '站' }, { v: '0.62', k: '公里' }, { v: '1', k: '分钟' }, { v: '2', k: '一次答对' }])
  const bare = buildFinale({ cards: [], nodes: [], topicName: '海上方舟', date: new Date(2026, 0, 2) })
  assert.equal(bare.card.kicker, '2026.01.02')
  assert.equal(bare.card.take, '收下《海上方舟》的纪念')
  assert.equal(bare.card.ending, '完成')
  assert.equal(bare.card.no, 'No. 2224')   // 原型同:没有主题 id 时按 1224
  const wxml = zhSource(path.join(ROOT, 'pages/playkit/components/chapter-flip/index.wxml'))
  assert.match(wxml, /<view class="cfs__tt">\{\{souvenir\.take\}\}<\/view>/)
  for (const t of ['左右拖动转一转 · 轻点翻面', '生成分享卡 · 发朋友圈', '再走一条线', '看这一趟的记录']) assert.ok(wxml.includes(t), t)
})

test('finale-r7b:卡静止时斜立(原型对照图)、提示不被三颗钮盖住、每种外观都垫阅读面的世界底图', () => {
  const read = (rel) => zhSource(path.join(ROOT, rel))
  const wxs = read('pages/playkit/components/chapter-flip/card.wxs')
  assert.match(wxs, /var REST_X = 4, REST_Y = -16;/)
  assert.match(wxs, /rotateX\(' \+ \(st\.rx \+ REST_X\)\.toFixed\(2\) \+ 'deg\) rotateY\(' \+ \(st\.ry \+ REST_Y\)/)
  const css = read('pages/playkit/components/chapter-flip/index.wxss')
  // 原型 .sc__acts bottom 34px 已含底部安全区:钮顶 640 > 提示 626 + 12
  assert.match(css, /\.cfs__acts \{[^}]*bottom: max\(65rpx, env\(safe-area-inset-bottom\)\);/)
  assert.match(css, /\.cfs__hint \{[^}]*top: 1204rpx;/)
  const wxml = read('pages/playkit/components/chapter-flip/index.wxml')
  assert.match(wxml, /<view class="cfs__bg" wx:if="\{\{souvenir\.bg\}\}" style="background-image:url\(\{\{souvenir\.bg\}\}\)"/)
  assert.match(wxml, /<image class="cfs__bg cfs__cy" src="\{\{souvenir\.city\}\}"/)
  assert.match(wxml, /<text class="cfs__cr"[^>]*>\{\{souvenir\.credit\}\}<\/text>/)
  const page = read('pages/play/index.js')
  assert.match(page, /Object\.assign\(flip\.card, \{ bg: d\.worldBg, city: d\.lookCity, credit: d\.lookCityCredit \}\)/)
  const flip = buildFinale({ cards: [{ id: 1, title: '一' }], nodes: [], topicName: '旧物罢工' })
  Object.assign(flip.card, { bg: 'data:image/jpeg;base64,AA', city: 'https://x/city-default-0.jpg', credit: 'CC BY 4.0' })
  const c = mountFinale({ mode: 'finale', faces: flip.faces, info: flip.info, card: flip.card, look: { style: 'CYBER' } })
  assert.equal(c.data.souvenir.bg, 'data:image/jpeg;base64,AA')
  assert.equal(c.data.souvenir.city, 'https://x/city-default-0.jpg')
  assert.equal(c.data.souvenir.credit, 'CC BY 4.0')
})
