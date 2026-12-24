// 按 pages/merchant/shared/utils 生成,只留本分包用到的部分;别手改,跑 scripts/gen-shared-copies.js --write
function numberValue(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string' || !value.trim()) return null;
  var parsed = Number(value.trim());
  return Number.isFinite(parsed) ? parsed : null;
}
function isRecord(value) {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
function isAllowedState(value) {
  return Number.isInteger(value) && value >= 0 && value <= 2;
}
function normalizeApplication(source) {
  if (!isRecord(source) || source.id === null || source.id === undefined || source.id === '') return null;
  var id = numberValue(source.id);
  var status = numberValue(source.status);
  var accountStatus = numberValue(source.accountStatus);
  if (!Number.isFinite(id) || id <= 0 || !isAllowedState(status) || !isAllowedState(accountStatus)) return null;
  return Object.assign({}, source, { id: id, status: status, accountStatus: accountStatus });
}
function resolveApplicationResponse(res) {
  if (!isRecord(res) || !(res.code === 200 || res.code === '200')) return null;
  if ((res.data === null || res.data === undefined) && res.applicationState === 'NONE') {
    return { kind: 'none', data: null };
  }
  var application = normalizeApplication(res.data);
  // 1201 A-01:/info 对「已通过且启用、经营身份却没能生效」的本人行附 applicationState=ACTIVATING,随行带进投影
  if (application && res.applicationState === 'ACTIVATING') application.activationPending = true;
  return application ? { kind: 'application', data: application } : null;
}
module.exports = { resolveApplicationResponse };
