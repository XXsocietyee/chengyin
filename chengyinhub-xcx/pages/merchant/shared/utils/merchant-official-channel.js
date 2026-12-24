// 按 pages/coop/shared/utils 生成,只留本分包用到的部分;别手改,跑 scripts/gen-shared-copies.js --write
function isMerchantRecruitableEvent(event) {
  const status = Number(event && event.status);
  const policy = event && event.fulfillmentPolicy;
  return (status === 1 || status === 2)
    && (policy === 'OPTIONAL_PARTNERS' || policy === 'REQUIRED_FULFILLMENT');
}
// F21(2026-09-15 产品裁决 A 案「缺口期间从商家招募口径撤下或标缺口」;本仓选标缺口):
// 后端 listPublic/detail 的 recruitmentBlocked=true 表示必须承接模式的关键承接方缺失。
// 2026-09-17 用户拍板(裁定 C):主标固定「信息不全」,副文案以后端 recruitmentBlockedReason
// 为准(与发布检查同源),缺失时用裁决原文兜底。商家招募列表与玩家公开列表共用这一份文案。
const GAP_LABEL = '信息不全';
const GAP_REASON_FALLBACK = '关键承接方缺失，待补位';
function recruitmentGapLabel(event) {
  return event && event.recruitmentBlocked === true ? GAP_LABEL : '';
}
function recruitmentGapText(event) {
  if (!event || event.recruitmentBlocked !== true) return '';
  const reason = String(event.recruitmentBlockedReason == null ? '' : event.recruitmentBlockedReason).trim();
  return reason || GAP_REASON_FALLBACK;
}
function decorateRecruitableEvent(event) {
  return Object.assign({}, event, {
    recruitmentGapLabel: recruitmentGapLabel(event),
    recruitmentGapText: recruitmentGapText(event),
  });
}
module.exports = { isMerchantRecruitableEvent, decorateRecruitableEvent };
