'use strict';
// review-1221 #7:长边缩到 1280 再传(wx.compressImage 2.26.0);失败照传原图
const LONG = 1280;
function shrinkPhoto(path, done) {
  if (!path || typeof wx === 'undefined' || !wx.getImageInfo || !wx.compressImage) { done(path); return; }
  wx.getImageInfo({
    src: path,
    success: (i) => {
      const w = +i.width || 0, h = +i.height || 0;
      if (Math.max(w, h) <= LONG) { done(path); return; }
      const o = { src: path, quality: 80, success: (r) => done((r && r.tempFilePath) || path), fail: () => done(path) };
      o[w >= h ? 'compressedWidth' : 'compressedHeight'] = LONG;
      wx.compressImage(o);
    },
    fail: () => done(path),
  });
}
module.exports = { shrinkPhoto };
