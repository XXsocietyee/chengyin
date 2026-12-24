'use strict'
// 票夹左右两边各露出来的那一截，关掉票夹以前从那张整屏图上剪成一张长条：左半是左边，右半是右边。里侧和上下淡掉，叠在护照的底上看不出边。
// 护照合上的时候拿它跟着底一起浮出来（run-passport/ticket.js 的 sides，位置那几个数两边一样）
const OVER = 12, MORE = 24, SOFT = 10
/** cv 整屏图，W 屏宽；card 正中那张票在哪 { x, y, h } */
function cut(cv, W, card, make) {
  const D = cv.width / W, w = Math.round(card.x * D), h = Math.round((card.h + MORE) * D), y = Math.round((card.y - OVER) * D), s = Math.round(SOFT * D), c = make(w * 2, h), x = c.getContext('2d')
  x.drawImage(cv, 0, y, w, h, 0, 0, w, h); x.drawImage(cv, cv.width - w, y, w, h, w, 0, w, h)
  x.globalCompositeOperation = 'destination-out'
  ;[[w, 0, w - s, 0], [w, 0, w + s, 0], [0, 0, 0, s], [0, h, 0, h - s]].forEach(([a, b, p, q]) => {
    const g = x.createLinearGradient(a, b, p, q)
    g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g /* ds-ok: 遮罩 */
    if (a === p) x.fillRect(0, Math.min(b, q), w * 2, s); else x.fillRect(Math.min(a, p), 0, s, h)
  })
  return c
}
module.exports = { cut, OVER, MORE }
