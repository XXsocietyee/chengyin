// 屏幕多大、底下留多少。run-open、run-points 共用；只有这里问手机，engine/ 里不碰 wx
function screen() {
  try {
    const w = wx.getWindowInfo(), s = w.safeArea;
    return { W: w.windowWidth, H: w.windowHeight, dpr: w.pixelRatio || 2, safe: s ? Math.max(0, (w.screenHeight || w.windowHeight) - s.bottom) : 0 };
  } catch (e) { return { W: 390, H: 844, dpr: 2, safe: 0 }; }
}
module.exports = { screen };
