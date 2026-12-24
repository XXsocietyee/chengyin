// 星尘默认那张底图烘多细：照屏幕真实像素，微信二维画布一边最多 1365，超了就取装得下的最大。画的内容不变，别的外观都是 1 倍。
const MAX = 1365, QUALITY = 0.98;
const is = (look) => String(look.style).toUpperCase() === 'STARDUST' && ['', 'DEFAULT'].includes(String(look.palette || '').toUpperCase());
/** w×h（css 像素）的图，一个 css 像素画几颗 */
const scaleOf = (look, w, h) => (is(look) ? Math.max(1, Math.min(wx.getWindowInfo().pixelRatio || 1, MAX / w, MAX / h)) : 1);
/** 很细的一层噪点，最多亮两级：深色渐变才看不出一圈一圈。固定的，每次一样 */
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

module.exports = { is, scaleOf, paint, QUALITY };
