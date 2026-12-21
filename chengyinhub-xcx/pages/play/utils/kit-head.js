// P-09 第四轮(业主 2026-11-03):整屏猜数字的题目和返回钮、微信胶囊在同一行。
// 返回钮是 88rpx 的圆,和胶囊竖向居中对齐:顶 = 胶囊中线 - 半个钮高(px)。拿不到胶囊坐标时退回 actionTop。
function kitHeadChrome(chrome, windowInfo, menu) {
  const out = Object.assign({}, chrome);
  const width = Number((windowInfo || {}).windowWidth) || 375;
  const btn = 88 * width / 750;
  const top = Number(menu && menu.top);
  const height = Number(menu && menu.height);
  out.kitTop = Number.isFinite(top) && height > 0
    ? Math.max(0, Math.round(top + height / 2 - btn / 2))
    : out.actionTop;
  // proto/nav-r7:左上返回钮(pages/play/cy-back.wxss .cyb--at)与同行标题都以胶囊中线为准;拿不到胶囊时按 actionTop 那颗 32px 胶囊估中线。
  out.backMid = Number.isFinite(top) && height > 0
    ? Math.round(top + height / 2)
    : (Number(out.actionTop) || 0) + 16;
  // Skyline:WXSS 支持表没有 max() / min()(skyline/wxss.html 类型支持列表只列 calc()),故事流玩法锚点 top:calc(0px - max(…)) 不生效,
  // 对准时卡顶贴屏顶、题干压在 HUD 下(z27 真机 Q53)。这里按同一式子先算好 px:max(渐隐终点 340rpx, contentTop + 钮高 88 + space-4 32rpx),外观页再取 350rpx(.chfull.is-proto --chfull-kit-top)。WebView 仍走原 CSS。
  const aim = Math.max(340 * width / 750, (Number(out.contentTop) || 0) + 120 * width / 750);
  out.kitAim = Math.round(aim);
  out.kitAimLk = Math.round(Math.max(aim, 350 * width / 750));
  return out;
}

module.exports = { kitHeadChrome };
