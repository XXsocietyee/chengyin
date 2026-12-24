'use strict'
// 颜色：字和底从 skins/ 来，亮纸不亮纸和分点那屏同一张表；col 只在没有离屏画布时用
const { skin } = require('../../../skins/index.js')
const { dress } = require('../../run-points/engine/dress.js')
const COL = { hp: '#ff2f4b', sta: '#ffad0a' } /* ds-ok 和 solid.js 的心、闪电同色 */
// 末世黄、红、蓝的天顶偏亮，上面那排字背后压一层暗。和网页 proto/run/src/ball.js 的 HIGH 是同一张表
const HIGH = { survival: { yellow: 0.22, red: 0.44, blue: 0.54 } }
const tone = (look, pal) => { const s = skin(look, pal); return { look: s.look, ink: s.ink, bg: s.bg, light: dress(look, pal).light, high: (HIGH[s.look] || {})[s.pal] || 0, col: COL } }
module.exports = { tone }
