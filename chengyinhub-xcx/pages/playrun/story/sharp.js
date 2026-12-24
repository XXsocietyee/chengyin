// 星尘默认那张底图烘多细：照屏幕真实像素。微信二维画布一边最多 1365，一张的那份取装得下的最大；tiles 分块烘到真实倍数。画的内容不变，别的外观都是 1 倍。
const MAX = 1365, QUALITY = 0.98;
const is = (look) => String(look.style).toUpperCase() === 'STARDUST' && ['', 'DEFAULT'].includes(String(look.palette || '').toUpperCase());
/** w×h（css 像素）的图，一个 css 像素画几颗 */
const scaleOf = (look, w, h) => (is(look) ? Math.max(1, Math.min(wx.getWindowInfo().pixelRatio || 1, MAX / w, MAX / h)) : 1);
/** 很细的一层噪点，最多亮两级：深色渐变才看不出一圈一圈。固定的，每次一样 */
function grain(x, w, h, y0 = 0) {
  const N = 128, c = wx.createOffscreenCanvas({ type: '2d', width: N, height: N });
  try {
    const y = c.getContext('2d'), id = y.createImageData(N, N), d = id.data;
    for (let i = 0, a = 7; i < d.length; i += 4) { a = (a * 16807) % 2147483647; d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = a % 3; }
    y.putImageData(id, 0, 0);
    for (let v = -(y0 % N); v < h; v += N) for (let u = 0; u < w; u += N) x.drawImage(c, u, v);
  } finally { c.width = c.height = 0; }
}
/** 画布已经是 w·s × h·s：放大了画，再撒噪点 */
function paint(x, s, w, h, draw) {
  x.save(); x.scale(s, s); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; draw(x); x.restore();
  try { grain(x, w * s, h * s); } catch (e) { /* 旧基础库写不了像素：少一层噪点 */ }
}

/** 低内存老手机：同 play-look.js readLiteDevice */
const low = () => { const v = Number(((wx.getDeviceInfo && wx.getDeviceInfo()) || {}).benchmarkLevel); return v > 0 && v < 20; };
const rest = () => new Promise((ok) => { setTimeout(ok, 16); });
/**
 * 整屏分几块烘到屏幕真实倍数（最多 3，低端机 2）：g 是 ground.open 给的。一块一块来，中间让一让，用完就放。
 * → [{ u, y, w, h }]，单位 css 像素，上下接着铺满一屏。live() 是 false 就不要了
 */
async function tiles(g, W, H, live = () => true) {
  const s = Math.min(wx.getWindowInfo().pixelRatio || 1, low() ? 2 : 3, MAX / W), step = Math.floor(MAX / s), n = Math.ceil(H / step), tall = Math.ceil(H / n), out = [];
  for (let i = 0; i < n; i += 1) {
    if (i) await rest();
    if (!live()) return null;
    const y = i * tall, h = Math.min(tall, H - y), c = wx.createOffscreenCanvas({ type: '2d', width: Math.floor(W * s + 0.01), height: Math.round(h * s) });
    try {
      const x = c.getContext('2d'); x.save(); x.scale(s, s); x.translate(-g.x, -g.y - y); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; g.paint(x); x.restore();
      try { grain(x, c.width, c.height, Math.round(y * s)); } catch (e) { /* 少一层噪点 */ }
      const u = await new Promise((ok, no) => { wx.canvasToTempFilePath({ canvas: c, fileType: 'jpg', quality: QUALITY, success: (r) => ok(r.tempFilePath), fail: no }); });
      out.push({ u, y, w: c.width / s, h: c.height / s });
    } finally { c.width = c.height = 0; }
  }
  return live() ? out : null;
}

module.exports = { is, scaleOf, paint, tiles, QUALITY };
