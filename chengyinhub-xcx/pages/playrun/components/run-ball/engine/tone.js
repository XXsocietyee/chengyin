'use strict'
// 颜色：字和底从 skins/ 来；心红、体力黄四套主题都一样，灯管、灯芯、撕纸的白边是材料本色（原型 ball.js 的 COL、FILL）
const { skin } = require('../../../skins/index.js')
const FIX = { col: { hp: '#ff453a', sta: '#ffb800' }, tube: '#5b616e', core: '#ffffff', edge: '#fff8ea' }
const tone = (look, pal) => { const s = skin(look, pal); return Object.assign({ look: s.look, ink: s.ink, bg: s.bg }, FIX) }
module.exports = { tone }
