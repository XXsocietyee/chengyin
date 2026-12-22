'use strict';
// B1:线上脚本错误/未处理的 Promise 拒绝 → 微信「实时日志」(小程序管理后台 → 开发 → 运维中心 → 实时日志)。
// 脱敏:长数字(手机号/订单号/openid 片段)、长令牌串一律打码;截断;同一消息只报一次,单次启动最多 10 条。
const MAX_REPORTS = 10;
const seen = Object.create(null);
let reported = 0;

function sanitize(value) {
  let text = '';
  if (value instanceof Error) text = (value.message || '') + '\n' + (value.stack || '');
  else if (typeof value === 'string') text = value;
  else { try { text = JSON.stringify(value); } catch (e) { text = String(value); } }
  return String(text || '')
    .replace(/Bearer\s+\S+/gi, 'Bearer ***')
    .replace(/[A-Za-z0-9._~+/=-]{24,}/g, '***')
    .replace(/\d{7,}/g, '#')
    .slice(0, 400);
}

// r17-L22 监控编号见 docs/delivery/r17/L22.md
const MONITOR = { error: '1', rejection: '2', net_fail: '3', dead_end: '4', kit_fail: '5' };
const ID = /^[1-9]\d{0,14}$/;

function idsOf(ctx) {
  const out = {};
  ['topicId', 'chapterId', 'nodeId'].forEach((k) => { const v = String((ctx && ctx[k]) == null ? '' : ctx[k]); if (ID.test(v)) out[k] = v; });
  return out;
}

function reportClientError(kind, value, deps, ctx) {
  const wxApi = (deps && deps.wx) || (typeof wx !== 'undefined' ? wx : null);
  if (!wxApi || reported >= MAX_REPORTS) return false;
  const message = sanitize(value);
  const key = kind + ':' + message.slice(0, 120);
  if (!message || seen[key]) return false;
  seen[key] = true;
  reported += 1;
  const ids = idsOf(ctx);
  try { if (MONITOR[kind] && typeof wxApi.reportMonitor === 'function') wxApi.reportMonitor(MONITOR[kind], 1); } catch (e) {}
  try {
    // deps.analytics === null:不进埋点队列(断网)
    const analytics = deps && 'analytics' in deps ? deps.analytics : require('./analytics.js');
    if (analytics) analytics.track('client_error', { bizType: ids.nodeId ? 'topic_node' : '', bizId: ids.nodeId || null, properties: Object.assign({ kind: String(kind).slice(0, 24) }, ids) });
  } catch (e) {}
  try {
    const log = typeof wxApi.getRealtimeLogManager === 'function' ? wxApi.getRealtimeLogManager() : null;
    if (!log) return false;
    if (typeof log.addFilterMsg === 'function') {
      log.addFilterMsg('client_error');
      if (ids.topicId) log.addFilterMsg('t' + ids.topicId);
    }
    ids.topicId ? log.error('client_error', kind, message, ids) : log.error('client_error', kind, message);
    return true;
  } catch (e) { return false; }
}

function resetClientErrorReports() { reported = 0; for (const k of Object.keys(seen)) delete seen[k]; }

module.exports = { reportClientError, sanitize, resetClientErrorReports, MAX_REPORTS, MONITOR };
