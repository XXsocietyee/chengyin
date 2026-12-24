// 按 pages/coop/utils 生成,只留本分包用到的部分;别手改,跑 scripts/gen-shared-copies.js --write
'use strict';
const { parseInviteId } = require('../../../utils/coop-invite-view.js');
const validRequestId = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(value);
const responseCode = value => typeof value === 'number' && Number.isInteger(value) && value >= 100 && value <= 599
  || typeof value === 'string' && /^[1-5][0-9]{2}$/.test(value) ? Number(value) : 0;
const exactId = value => typeof value === 'string' && parseInviteId(value) === value;
function context(payload) {
  const result = { inviteType: Number(payload.inviteType), topicId: parseInviteId(payload.topicId),
    toType: payload.toType, toId: parseInviteId(payload.toId),
    scope: Number(payload.inviteType) === 0 && payload.scope === 'MERCHANT' ? 'MERCHANT' : '' };
  if (payload.supplyStationId != null) result.supplyStationId = parseInviteId(payload.supplyStationId);
  return result;
}
function writeKey(owner, payload) {
  const c = context(payload);
  const fields = [c.inviteType, c.scope, c.topicId, c.toId];
  if (Object.prototype.hasOwnProperty.call(c, 'supplyStationId')) fields.push(c.supplyStationId);
  return owner + ':coop-invite:' + JSON.stringify(fields);
}
function receipt(value) {
  if (!value || typeof value !== 'object' || !validRequestId(value.requestId)) return null;
  if (value.state === 'NOT_FOUND' || value.state === 'UNAVAILABLE') {
    return Object.keys(value).every(k => k === 'state' || k === 'requestId') ? { state: value.state, requestId: value.requestId } : null;
  }
  if (value.state !== 'CREATED' || !exactId(value.inviteId) || !exactId(value.topicId) || !exactId(value.toId)
      || ![0, 1].includes(value.inviteType) || value.toType !== (value.inviteType === 1 ? 'club' : 'merchant')
      || !['', 'MERCHANT'].includes(value.scope) || value.inviteType === 1 && value.scope !== '') return null;
  if (value.supplyStationId != null && (!exactId(value.supplyStationId) || value.inviteType !== 0)) return null;
  const result = { state: value.state, requestId: value.requestId, inviteId: value.inviteId,
    inviteType: value.inviteType, topicId: value.topicId, toType: value.toType, toId: value.toId, scope: value.scope };
  if (value.supplyStationId != null) result.supplyStationId = value.supplyStationId;
  return result;
}
function classify(res, httpStatus, requestId) {
  const status = responseCode(httpStatus), code = responseCode(res && res.code), unknown = { status: 'unknown' };
  if (httpStatus != null && !status || !res || res.reason === 'sessionChanged' || status === 409 || code === 409) return unknown;
  if (status && status !== 200) return status >= 400 && status < 500 && status !== 408 ? { status: 'failed', response: res } : unknown;
  // Server contract: POST success data = CoopInviteRequestResult.created(receipt, replayed).
  const created = code === 200 ? receipt(res.data) : null;
  if (created && created.state === 'CREATED' && created.requestId === requestId
      && typeof res.data.replayed === 'boolean') return { status: 'success', response: res };
  if (code >= 400 && code < 500 && code !== 408 || code === 500 && /^招商写入已关闭/.test(String(res.msg || ''))) return { status: 'failed', response: res };
  return unknown;
}
module.exports = { writeKey, classify };
