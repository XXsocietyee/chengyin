'use strict';
// 12-19 业主 #46/#47(docs/contracts/im-dm-gate-group-extras-20261219.md):消息请求、发送拒绝、撤回/编辑标记。
// 只把服务端字段收成本页能直接画的状态,不在本地判定谁能发 —— 判定永远以服务端回答为准。
// 旧服务端没有 dmRequest / errorCode / extraJson.recalled 时一律落到「和今天一样」。

// 收件人:待处理或已拒绝都给接受/拒绝条(合同:拒绝后仍可再接受)。请求方:永远只是「等待对方接受」。
function dmState(dmRequest) {
  if (!dmRequest || typeof dmRequest !== 'object' || Array.isArray(dmRequest)) return 'none';
  if (dmRequest.role === 'RECIPIENT' && (dmRequest.status === 'PENDING' || dmRequest.status === 'DECLINED')) return 'incoming';
  if (dmRequest.role === 'REQUESTER' && dmRequest.status !== 'ACCEPTED') return 'waiting';
  return 'none';
}

// 消息列表分组口径与合同一致:只收 RECIPIENT + PENDING。
function isIncomingRequest(row) {
  const r = row && row.dmRequest;
  return !!r && typeof r === 'object' && r.role === 'RECIPIENT' && r.status === 'PENDING';
}

// /dm/permission 的 REQUEST 且可发:输入栏只收文字,长度按服务端给的上限。其余模式不改输入栏。
function requestLimits(data) {
  if (!data || typeof data !== 'object' || data.mode !== 'REQUEST' || data.canSend !== true) return null;
  const limits = data.requestLimits && typeof data.requestLimits === 'object' ? data.requestLimits : {};
  const max = Number(limits.maxLength);
  const maxLength = Number.isSafeInteger(max) && max > 0 ? max : 500;
  const parts = ['仅文字'];
  if (limits.linksAllowed !== true) parts.push('不含链接');
  parts.push(maxLength + ' 字内');
  return { maxLength, hint: parts.join(' · ') };
}

// 发送被服务端业务拒绝(带 IM_* 稳定错误码):不是网络失败,重发同一条不会变。
// 返回 null = 不是这类拒绝,按原来的失败气泡 + 重试处理。
function sendRefusal(res) {
  if (!res || typeof res !== 'object' || typeof res.errorCode !== 'string' || !/^IM_[A-Z_]+$/.test(res.errorCode)) return null;
  const msg = typeof res.msg === 'string' && res.msg.trim() ? res.msg.trim() : '发送失败';
  let retryAfter = 0;
  if (res.errorCode === 'IM_SLOW_MODE') {
    const n = Math.ceil(Number(res.data && res.data.retryAfterSeconds));
    retryAfter = Number.isFinite(n) && n > 0 ? Math.min(n, 3600) : 0;
  }
  return { errorCode: res.errorCode, msg, retryAfter };
}

function extraOf(m) {
  if (!m || typeof m.extraJson !== 'string' || !m.extraJson) return null;
  try {
    const v = JSON.parse(m.extraJson);
    return v && typeof v === 'object' && !Array.isArray(v) ? v : null;
  } catch (e) { return null; }
}

// 撤回:合同 status=1(ImMessage.STATUS_RECALLED),extraJson.recalledBy 只区分谁撤回。
// 先于 msgType 判定,图片/卡片撤回后也不再按原类型画。
// 注销清空的消息(extraJson.deletedMessage)同样只画一行灰字「消息已删除」,不带名字和头像;旧版本按普通文字显示同一句。
function recallText(m) {
  if (!m) return '';
  const extra = extraOf(m);
  if (extra && extra.deletedMessage === true) return '消息已删除';
  if (m.status == null || Number(m.status) !== 1) return '';
  return extra && extra.recalledBy === 'ADMIN' ? '管理员撤回了一条消息' : '消息已撤回';
}

function isEdited(m) {
  if (!m || Number(m.msgType) !== 1) return false;
  const extra = extraOf(m);
  return !!extra && extra.edited === true;
}

module.exports = { dmState, isIncomingRequest, requestLimits, sendRefusal, recallText, isEdited };
