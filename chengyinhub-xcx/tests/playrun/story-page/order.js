'use strict'
// 记下每一毫秒屏上最上面是哪一层。只看页面数据，规则照 index.wxml 的层级和显示条件抄：
// 出发页 121、飞越 133、章节开场 130、骰子 107 压在故事页上面；故事页自己不透明又没被开场盖住，就算露出来了。

function layerOf(d) {
  if (d.routeFly && d.routeFly.show) return 'fly'
  if (d.chapterFull && d.chapterGate.show) return 'gate'
  if (d.storyIntro.show) return 'brief'
  if (!d.chapterFull) return 'map'
  if (d.order && d.order !== 'read') return d.order === 'dice' && (d.dice.plain || (d.dice.on && d.dice.scene !== 'boot')) ? 'dice' : 'wait'
  if (d.dice.on && d.dice.veil) return d.dice.scene === 'boot' ? 'wait' : 'dice'
  return 'story'
}
/** 每次 setData 以后看一眼。返回 [{ at, layer, n }]，n 是故事页铺着几段 */
function watch(page) {
  const t0 = Date.now(), rows = [], raw = page.setData
  const look = () => {
    const layer = layerOf(page.data), n = (page.data.chapterParas || []).length, last = rows[rows.length - 1]
    if (!last || last.layer !== layer || last.n !== n) rows.push({ at: Math.round(Date.now() - t0), layer, n })
  }
  page.setData = function (p, cb) { raw.call(page, p, () => { look(); if (cb) cb() }) }
  look()
  return rows
}
const line = (rows) => rows.map((r) => `${r.at} ${r.layer}${r.layer === 'story' ? '(' + r.n + '段)' : ''}`).join(' → ')
module.exports = { watch, line, layerOf }
