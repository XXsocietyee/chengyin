// 取景卡里挂不挂微信原生 <camera>(2026-12-09 proto/camera-r7:原型取景卡里是满框的实景,不是黑底小相机图标)。
// 拍照审核 / 问答拍照 / 拍物成卡三屏共用这一条判断:
//   · 开发者工具里不挂(模拟器的相机是黑屏或系统摄像头,看着像坏了),回落到原来的占位图标;
//   · 相机权限已被拒(scope.camera === false)不挂,不再弹第二次授权;
//   · 其余情况挂上,由 <camera> 自己发起授权,被拒 / 起不来走 binderror 回落。
// 判定与提交不经过这里:拍到的仍是一张临时图,照旧交给页面走上传 + 提交。

/** 当前是不是开发者工具。拿不到设备信息时当作真机(挂相机,起不来自有 binderror 兜底)。 */
function isDevtools() {
  try {
    if (typeof wx === 'undefined') return false;
    const info = wx.getDeviceInfo ? wx.getDeviceInfo() : (wx.getSystemInfoSync && wx.getSystemInfoSync());
    return !!info && info.platform === 'devtools';
  } catch (e) { return false; }
}

/** cb(true) = 可以在取景卡里挂实时相机;cb(false) = 用占位图标。永远只回调一次。 */
function checkLiveCam(cb) {
  if (typeof wx === 'undefined' || isDevtools()) { cb(false); return; }
  if (!wx.getSetting) { cb(true); return; }
  let done = false;
  const once = (v) => { if (!done) { done = true; cb(v); } };
  try {
    wx.getSetting({
      success: (res) => once(!(res && res.authSetting && res.authSetting['scope.camera'] === false)),
      fail: () => once(true),
    });
  } catch (e) { once(true); }
}

module.exports = { isDevtools, checkLiveCam };
