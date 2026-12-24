// 按 pages/merchant/shared/utils 生成,只留本分包用到的部分;别手改,跑 scripts/gen-shared-copies.js --write
/**
 * 资料/形象审核回执文案(W10b #25)· 只把后端回执翻成一句话,不自己推断状态。
 *
 * 合同来源:
 *   GET /api/user/profile/review → data: { available, currentVersion, avatar: { versionNo, state, live } | null }
 *   GET /api/merchant/npc/review、POST /api/merchant/npc/save 的 receipt
 *        → { hasProfile, review, reviewReason, playerVisible, avatarReview }
 *   state / review / avatarReview ∈ PENDING | APPROVED | REJECTED | NOT_SUBMITTED | NOT_REQUIRED
 *
 * 规则:NOT_SUBMITTED(没有送检记录)不是「通过」,也不说「审核中」——什么都不说;
 * 回执缺失或读失败同样返回空串,页面不显示任何审核结论。
 */

function memberAvatarText(receipt) {
  if (!receipt || receipt.available !== true || !receipt.avatar) return '';
  var avatar = receipt.avatar;
  var live = avatar.live === true;
  if (avatar.state === 'PENDING') return live ? '头像已更新，图片安全复核中；未通过会被撤下' : '';
  if (avatar.state === 'APPROVED') return live ? '头像已通过图片安全复核' : '';
  if (avatar.state === 'REJECTED') {
    return live ? '头像未通过图片安全复核，正在撤下，请换一张' : '上次提交的头像未通过图片安全复核，已撤下，请换一张';
  }
  return '';
}
module.exports = { memberAvatarText: memberAvatarText };
