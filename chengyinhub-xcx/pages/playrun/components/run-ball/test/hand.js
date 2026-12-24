'use strict'
// 模拟的手：真机那样一条条喂加速度（单位 g，带重力）。a 米/秒²，f 每秒来回几趟；摇一阵歇一阵，方向慢慢变，力气忽大忽小
const rng = require('../../../core/rng.js')
const G = 9.80665, HAND = { 轻轻摇: [10, 3], 平常摇: [16, 3.5], 慢慢甩: [14, 2.2], 快快摇: [22, 4.5], 用力摇: [34, 4] }
function createHand(kind, seed) {
  const [A, F] = HAND[kind] || [0, 1], r = rng(seed * 77 + 1); let th = r() * 6
  /** t 秒 → 一条读数。kind 不认识就是手拿着不动：只有手抖 */
  return (t) => {
    th += (r() - 0.5) * 0.25; const on = HAND[kind] && t > 0.8 && t % 3 < 2.5, a = on ? A * (0.7 + 0.6 * r()) * Math.sin(6.283 * F * t) : (r() - 0.5) * 1.6
    return { x: a * Math.cos(th) / G, y: 0.75 + a * Math.sin(th) * 0.8 / G, z: 0.6 + a * Math.sin(th * 0.7) * 0.4 / G }
  }
}
module.exports = { createHand, HAND }
