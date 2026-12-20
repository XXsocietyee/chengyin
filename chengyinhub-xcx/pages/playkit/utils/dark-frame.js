'use strict';
// 拍照前的本机快检:识物卡(playkit-objectcard)与拍照审核(playkit-photocheck)共用(1219 R6 BUG-15:拍照审核以前没有这一步,全黑照片照样交)。
/** 本机快检(真机 1219 K1):把照片缩到 32×32 读一遍亮度。平均亮度很低、或几乎没有起伏(镜头被捂住 / 全黑 / 一片纯色)= 拦下重拍。
 *  读不了(没有离屏画布、图片解不开)一律放行,判定照旧在服务端 —— 这一步只拦明显的空画面,不做内容审核。 */
const DARK_SIDE = 32;
function frameStats(data) {
  let sum = 0, sq = 0;
  const n = data.length / 4;
  for (let i = 0; i < data.length; i += 4) {
    const y = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    sum += y; sq += y * y;
  }
  const mean = n ? sum / n : 255;
  const sd = n ? Math.sqrt(Math.max(0, sq / n - mean * mean)) : 255;
  return { mean, sd };
}
function isDarkFrame(stats) { return !!stats && (stats.mean < 18 || stats.sd < 4); }
function darkFrame(path) {
  return new Promise((resolve) => {
    try {
      if (typeof wx === 'undefined' || typeof wx.createOffscreenCanvas !== 'function') { resolve(false); return; }
      const canvas = wx.createOffscreenCanvas({ type: '2d', width: DARK_SIDE, height: DARK_SIDE });
      const ctx = canvas && canvas.getContext && canvas.getContext('2d');
      if (!ctx || typeof canvas.createImage !== 'function') { resolve(false); return; }
      const img = canvas.createImage();
      const timer = setTimeout(() => resolve(false), 1500);
      img.onload = () => {
        clearTimeout(timer);
        try { ctx.drawImage(img, 0, 0, DARK_SIDE, DARK_SIDE); resolve(isDarkFrame(frameStats(ctx.getImageData(0, 0, DARK_SIDE, DARK_SIDE).data))); } catch (e) { resolve(false); }
        img.src = ''; canvas.width = canvas.height = 0;   // BUG-17:整张相机原图解在原生堆,判完就放
      };
      img.onerror = () => { clearTimeout(timer); resolve(false); };
      img.src = path;
    } catch (e) { resolve(false); }
  });
}
/** 这台机器能不能做快检(没有离屏画布就不做,照片原样往下走 —— 也免得每张照片多等一拍) */
function canCheck() { return typeof wx !== 'undefined' && typeof wx.createOffscreenCanvas === 'function'; }

module.exports = { canCheck, darkFrame, frameStats, isDarkFrame, DARK_SIDE };
