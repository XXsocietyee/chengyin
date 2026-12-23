// 手指在画布里的位置，页面像素。微信触摸事件、浏览器的指针和触摸事件都认。
// rect：画布在屏幕上的位置 { left, top, width, height }；画布被缩放过就再给 w、h（没缩放时的大小）
function point(e, rect) {
  const list = (e.touches && e.touches.length && e.touches) || (e.changedTouches && e.changedTouches.length && e.changedTouches);
  const t = list ? list[0] : e;
  const cx = t.clientX == null ? t.pageX : t.clientX;
  const cy = t.clientY == null ? t.pageY : t.clientY;
  // 微信画布的触摸点自带 x、y，已经是画布里的位置
  if (cx == null || !rect) return [t.x || 0, t.y || 0];
  const kx = rect.w && rect.width ? rect.width / rect.w : 1;
  const ky = rect.h && rect.height ? rect.height / rect.h : 1;
  return [(cx - rect.left) / kx, (cy - rect.top) / ky];
}

module.exports = { point };
