// 横滑卡带的「磁吸」(2026-12-14 业主:滑完要吸到第一张卡的位置,不能停在两张之间)。
// 用法:scroll-view 绑 bindscroll="…"、scroll-left="{{…}}"、scroll-with-animation;在 bindscroll 里调
//   snap(this, e, { key: 'reco', step: 689, apply: (px) => this.setData({ recoLeft: px }) })(key 只用来区分同页几条卡带)。
// 停手 120ms 没有新的滚动事件 = 惯性走完,按最近的一张吸过去。step = 一张卡宽 + 间距(rpx)。
const STOP_MS = 120;
let pxPerRpx = 0;
function rpxToPx(v) {
  if (!pxPerRpx) {
    let w = 375;
    try { w = (wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()).windowWidth || 375; } catch (e) { w = 375; }
    pxPerRpx = w / 750;
  }
  return v * pxPerRpx;
}
function snap(ctx, e, opt) {
  const left = (e && e.detail && e.detail.scrollLeft) || 0;
  const timers = ctx._railSnapTimers || (ctx._railSnapTimers = {});
  clearTimeout(timers[opt.key]);
  timers[opt.key] = setTimeout(() => {
    const step = rpxToPx(opt.step);
    const max = (e.detail.scrollWidth || 0) - rpxToPx(750);
    let target = Math.round(left / step) * step;
    if (max > 0 && target > max) target = max;   // 最后一张吸不到首位时,停在最右
    if (Math.abs(target - left) < 1) return;
    // scroll-left 和上次写的一样时组件不会动:交替加一点点小数,保证每次都生效
    const flip = (ctx._railSnapFlip = !ctx._railSnapFlip) ? 0.01 : 0;
    opt.apply(target + flip);
  }, STOP_MS);
}
function clear(ctx) {
  const timers = ctx._railSnapTimers || {};
  Object.keys(timers).forEach((k) => clearTimeout(timers[k]));
}
module.exports = { snap, clear };
