'use strict'
// 记下每一毫秒屏上最上面是哪一层。只看页面数据，规则照 index.wxml 的层级和显示条件抄：
// 进场 890、出发页 121（没开掷骰才有）、飞越 133、章节开场 130（第一章的封面 134）、骰子 107 压在故事页上面；故事页自己不透明又没被开场盖住，就算露出来了。

function layerOf(d) {
  if (d.enterIn && d.enterIn.on) return 'enter'   // 从票夹演着进来那一层 890，盖住底下所有的
  if (d.chapterFull && d.chapterGate.show && d.chapterGate.first) return 'gate'   // 第一章的封面 134，压过地图
  if (d.routeFly && d.routeFly.show) return 'fly'
  if (d.chapterFull && d.chapterGate.show) return 'gate'
  if (d.storyIntro.show) return 'brief'
  if (!d.chapterFull) return 'map'
  if (d.order && d.order !== 'read') return d.order === 'dice' && (d.dice.plain || (d.dice.on && d.dice.scene !== 'boot')) ? 'dice' : 'wait'
  if (d.dice.on && d.dice.veil) return d.dice.scene === 'boot' ? 'wait' : 'dice'
  return 'story'
}
// 返回钮、耳机不在故事页那层里，各有各的显示条件：直接拿 index.wxml 里的来算
const WXML = require('fs').readFileSync(require('path').join(__dirname, '../../../pages/play/index.wxml'), 'utf8')
const extra = ['<view class="rd-back', '<cy-walk-player'].map((tag) => {
  const at = WXML.indexOf(tag), m = /wx:if="\{\{([\s\S]*?)\}\}"/.exec(WXML.slice(at))
  if (at < 0 || !m) throw new Error('index.wxml 里找不到 ' + tag)
  const f = new Function('d', 'with (d) { return !!(' + m[1].replace(/([\w\]])\.(?=[a-zA-Z_])/g, '$1?.') + ') }')   // 没有的数据当没有，同小程序
  return (d) => f(new Proxy(d, { has: (_, k) => typeof k === 'string' && k !== 'undefined' }))
})
/** 还没轮到正文，返回钮或耳机先露了。骰子还没画出来、按钮版的开局，要留着返回 */
const early = (d) => !!d.order && d.order !== 'read' && !(d.order === 'dice' && (d.dice.plain || d.dice.scene === 'boot')) && extra.some((f) => f(d))
/** 每次 setData 以后看一眼。返回 [{ at, layer, n }]，n 是故事页铺着几段；rows.early 是先露了的时刻 */
function watch(page) {
  const t0 = Date.now(), rows = Object.assign([], { early: [] }), raw = page.setData
  const look = () => {
    if (early(page.data)) rows.early.push(Math.round(Date.now() - t0))
    const layer = layerOf(page.data), n = (page.data.chapterParas || []).length, last = rows[rows.length - 1]
    if (!last || last.layer !== layer || last.n !== n) rows.push({ at: Math.round(Date.now() - t0), layer, n })
  }
  page.setData = function (p, cb) { raw.call(page, p, () => { look(); if (cb) cb() }) }
  look()
  return rows
}
const line = (rows) => rows.map((r) => `${r.at} ${r.layer}${r.layer === 'story' ? '(' + r.n + '段)' : ''}`).join(' → ')
module.exports = { watch, line, layerOf }
