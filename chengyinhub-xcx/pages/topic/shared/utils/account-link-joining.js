// 按 pages/gerenziliao/shared/utils 生成,只留本分包用到的部分;别手改,跑 scripts/gen-shared-copies.js --write
// 客服合并账号期间点过「联系客服」的标记:按会员号存,只存时间、不存号码;资料页手机号一行据此显示「合并处理中」。
// 与 account-link.js 分开:这里不发任何请求。两个分包各一份逐字相同的副本。
function currentUser(app) {
  return String((app.getUserID && app.getUserID()) || '');
}
function joiningKey(id) { return 'accountLinkJoining_v1_' + id; }
function markJoining(app) {
  const id = currentUser(app);
  if (!id) return;
  try { wx.setStorageSync(joiningKey(id), Date.now()); } catch (e) { /* 存不下只影响资料页那一行 */ }
}
module.exports = { currentUser, markJoining };
