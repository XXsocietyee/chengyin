// 星尘默认那张底图照屏幕真实倍数烘（几倍由 core/canvas.js 定），再撒一层看不出的噪点，渐变才没有一圈一圈。画的内容不变，别的外观不走这里。
const { stillScale } = require('../core/canvas.js');
const QUALITY = 0.94;
const is = (look) => String(look.style).toUpperCase() === 'STARDUST' && ['', 'DEFAULT'].includes(String(look.palette || '').toUpperCase());
/** 噪点最多亮两级，固定的，每次一样 */
function grain(x, w, h) {
  const N = 128, c = wx.createOffscreenCanvas({ type: '2d', width: N, height: N });
  try {
    const y = c.getContext('2d'), id = y.createImageData(N, N), d = id.data;
    for (let i = 0, a = 7; i < d.length; i += 4) { a = (a * 16807) % 2147483647; d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = a % 3; }
    y.putImageData(id, 0, 0);
    for (let v = 0; v < h; v += N) for (let u = 0; u < w; u += N) x.drawImage(c, u, v);
  } finally { c.width = c.height = 0; }
}
/** 画布已经是 w·s × h·s：放大了画，再撒噪点 */
function paint(x, s, w, h, draw) {
  x.save(); x.scale(s, s); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; draw(x); x.restore();
  try { grain(x, w * s, h * s); } catch (e) { /* 旧基础库写不了像素：少一层噪点 */ }
}

module.exports = { is, stillScale, paint, QUALITY };
