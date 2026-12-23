// 最后一屏按这块屏排版。组件和故事页（算哪几句放不下）用同一份，两边才对得上。
function screenOf() {
  let w = {}, cap = null;
  try { w = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync(); } catch (e) { w = {}; }
  try { cap = wx.getMenuButtonBoundingClientRect(); } catch (e) { cap = null; }
  const H = w.windowHeight || 844, safe = w.safeArea;
  return { W: w.windowWidth || 390, H, dpr: w.pixelRatio || 2, top: (cap && cap.bottom) || (w.statusBarHeight || 0) + 36, bottom: safe && safe.bottom ? Math.max(0, (w.screenHeight || H) - safe.bottom) : 0 };
}

module.exports = { screenOf };
