'use strict'
// 颜色：字和底从 skins/ 来；心红、体力黄四套主题都一样，灯管、灯芯、撕纸的白边是材料本色（原型 ball.js 的 COL、FILL）
const { skin, contrast } = require('../../../skins/index.js')
const FIX = { col: { hp: '#ff453a', sta: '#ffb800' }, tube: '#7c8494', core: '#ffffff', edge: '#fff8ea' }
// rim：黄色落在米色纸上几乎看不见（对比不到 2），外框改用字色。红心落在牛皮纸上也一样。原型没有这个框，深底不加
const tone = (look, pal) => {
  const s = skin(look, pal), rim = {}
  Object.keys(FIX.col).forEach((k) => { rim[k] = contrast(FIX.col[k], s.bg) < 2 ? s.ink : '' })
  return Object.assign({ look: s.look, ink: s.ink, bg: s.bg, light: s.light, rim }, FIX)
}
module.exports = { tone }
