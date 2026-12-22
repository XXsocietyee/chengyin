// 客服合并账号期间点过「联系客服」的标记:按会员号存,只存时间、不存号码;资料页手机号一行据此显示「合并处理中」。
// 与 account-link.js 分开:这里不发任何请求。两个分包各一份逐字相同的副本。
const JOINING_MS = 30 * 24 * 60 * 60 * 1000; // 与服务端客服申请的有效期一致

function currentUser(app) {
  return String((app.getUserID && app.getUserID()) || '');
}

function joiningKey(id) { return 'accountLinkJoining_v1_' + id; }

function markJoining(app) {
  const id = currentUser(app);
  if (!id) return;
  try { wx.setStorageSync(joiningKey(id), Date.now()); } catch (e) { /* 存不下只影响资料页那一行 */ }
}

function isJoining(app) {
  const id = currentUser(app);
  if (!id) return false;
  try {
    const age = Date.now() - Number(wx.getStorageSync(joiningKey(id)) || 0);
    return age >= 0 && age < JOINING_MS;
  } catch (e) { return false; }
}

function clearJoining(app) {
  const id = currentUser(app);
  if (!id) return;
  try { if (wx.getStorageSync(joiningKey(id))) wx.removeStorageSync(joiningKey(id)); } catch (e) { /* 清不掉也会在 30 天后失效 */ }
}

module.exports = { currentUser, markJoining, isJoining, clearJoining };
