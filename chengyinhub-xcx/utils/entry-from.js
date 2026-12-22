// 这一页是从哪里打开的,只用于购买埋点:有上一页记它的路由,直接打开(分享、扫码、搜索)记微信场景值。
// 必须在 onLoad 里取一次存住,之后页面栈会变。取不到返回空串,调用方不带这个字段。
module.exports = function entryFrom() {
  try {
    const pages = getCurrentPages();
    const prev = pages[pages.length - 2];
    if (prev && prev.route) return String(prev.route).slice(0, 64);
    const scene = Number(wx.getEnterOptionsSync().scene);
    return scene > 0 ? 'scene_' + scene : '';
  } catch (e) { return ''; }
};
