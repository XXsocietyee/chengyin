/* 二十道光。搬自原型 feel.js，单位是设计稿像素（宽 390）。o = {x, y, col, px}，px 是一个单位等于几个画布像素（光晕不跟着缩放，要自己乘）。 */
const TAU = Math.PI * 2, ez = t => 1 - Math.pow(1 - t, 3);
const glow = (c, col, blur) => { c.shadowColor = col; c.shadowBlur = blur; c.shadowOffsetY = 0; };
/* 掷出 20：二十道光，一面一道 */
function nova(c, look, t, o) {
  const e = ez(t); c.strokeStyle = c.fillStyle = o.col; c.globalAlpha = 1 - t * t; c.lineCap = look === 'paper' ? 'butt' : 'round';
  if (look === 'cyber') glow(c, o.col, 7 * o.px);
  for (let i = 0; i < 20; i++) {
    const a = i / 20 * TAU - Math.PI / 2, r0 = 70 + 250 * e * e, r1 = 70 + 330 * e, p = [Math.cos(a), Math.sin(a)];
    if (look === 'stardust') for (let j = 0; j < 5; j++) { const r = r0 + (r1 - r0) * j / 4; c.beginPath(); c.arc(o.x + p[0] * r, o.y + p[1] * r, 2.6 - j * .4, 0, TAU); c.fill(); }
    else { c.lineWidth = look === 'paper' ? 7 : 3; c.beginPath(); c.moveTo(o.x + p[0] * r0, o.y + p[1] * r0); c.lineTo(o.x + p[0] * r1, o.y + p[1] * r1); c.stroke(); }
  }
}
/* 飞到多远：左、上、右、下，相对中心 */
const REACH = { nova: [-410, -410, 410, 410] };
module.exports = { nova, REACH };
