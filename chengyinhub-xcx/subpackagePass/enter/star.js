'use strict'
// 星尘进场：掉进黑洞。样子的定稿在 finale/hole-a（c131c6b1）proto/run/src/fin/hole-a.js，这里照着搬，设计不改。
// 接口见 run.js 开头。前半 star-front.js 在票夹页，后半 star-back.js 在游戏页，切在 HAND：两边那一格都是纯黑里一颗灯。
const L = require('./star-lens.js')
const F = require('./star-front.js')
const B = require('./star-back.js')

module.exports = {
  MS: L.SWAP,            // 完全换成真的那一屏
  HAND: L.HAND,
  STAY: 2300,            // 故事页还没到，前半停在这儿：贴着盘面，盘接着转
  HOLD: L.HO,            // 骰子没好就停在这儿往前飘
  LAND: L.LS,            // 从这一刻起底下真的那一屏要在画了
  SHOW: L.FADE,          // 真的那一屏没画出来就不变透
  MARKS: [[430, 14], [1700, [20, 30, 40]], [L.HAND - 150, 50], [L.TOUCH, 18]],
  GRADES: F.GRADES,
  front: F.front, back: B.back, cover: B.cover,
}
