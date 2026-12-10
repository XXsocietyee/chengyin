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

var i18n = require('../../../../utils/i18n.js');
i18n.register('profile', require('../../i18n/profile.js'));
function tr(key) { return i18n.t('profile', key); }

function memberAvatarText(receipt) {
  if (!receipt || receipt.available !== true || !receipt.avatar) return '';
  var avatar = receipt.avatar;
  var live = avatar.live === true;
  if (avatar.state === 'PENDING') return live ? tr('avatarPending') : '';
  if (avatar.state === 'APPROVED') return live ? tr('avatarApproved') : '';
  if (avatar.state === 'REJECTED') {
    return live ? tr('avatarRejectedLive') : tr('avatarRejected');
  }
  return '';
}

/** 门店 AI 形象:人设审核 + 玩家此刻能否看到 + 形象图复核,分开说,互不推断。 */
function merchantNpcText(receipt) {
  if (!receipt || receipt.hasProfile !== true) return '';
  var parts = [];
  if (receipt.review === 'PENDING') parts.push(tr('lookPending'));
  else if (receipt.review === 'REJECTED') parts.push(tr('lookRejected'));
  else if (receipt.review === 'APPROVED') parts.push(receipt.playerVisible === true ? tr('lookVisible') : tr('lookInactive'));
  if (receipt.avatarReview === 'PENDING') parts.push(tr('lookImgPending'));
  else if (receipt.avatarReview === 'REJECTED') parts.push(tr('lookImgRejected'));
  else if (receipt.avatarReview === 'APPROVED') parts.push(tr('lookImgApproved'));
  return parts.join(tr('joiner'));
}

module.exports = { memberAvatarText: memberAvatarText, merchantNpcText: merchantNpcText };
