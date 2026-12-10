// 帖子处置(F0521):me/enforcements 行是 SQL map(下划线键),同一处置可能因多次申诉 LEFT JOIN 出多行。
const i18n = require('../../../../utils/i18n.js');
i18n.register('settingsMore', require('../../i18n/settings-more.js'));
const tr = (key, params) => i18n.t('settingsMore', key, params);
// 处置类型 → 词典键(中文原文见 settings-more.js;TYPE_TEXT 仍按中文导出给既有调用方)
const TYPE_KEY = {
  LABEL: 'tLabel', DOWNRANK: 'tDownrank', SEARCH_EXCLUDE: 'tSearchExclude', INTERACTION_LIMIT: 'tInteractionLimit',
  HIDE_PENDING_REVIEW: 'tHidePending', REMOVE: 'tRemove', WARNING: 'tWarning', POST_RATE_LIMIT: 'tPostRate',
  COMMENT_TIMEOUT: 'tCommentTimeout', READ_ONLY: 'tReadOnly', TEMP_SUSPEND: 'tTempSuspend', PERMANENT_BAN: 'tPermBan',
};
const ZH = require('../../i18n/settings-more.js').zh;
const TYPE_TEXT = Object.keys(TYPE_KEY).reduce((out, k) => { out[k] = ZH[TYPE_KEY[k]]; return out; }, {});
const APPEAL_OPEN = ['SUBMITTED', 'REVIEWING'];

function positiveId(value) {
  if (typeof value !== 'number' && (typeof value !== 'string' || !/^\d+$/.test(value))) return null;
  const n = Number(value);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}
function text(value) { return typeof value === 'string' ? value.trim() : ''; }
function timeText(value) {
  if (typeof value === 'string') return value.slice(0, 16).replace('T', ' ');
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    const d = new Date(value);
    const pad = (n) => (n < 10 ? '0' : '') + n;
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }
  return '';
}

// 只有 UPHELD / REVERSED 是复核结论;ACTIVE 与申诉中都不得写成最终结论。
function stateOf(status, appealStatus) {
  if (status === 'REVERSED' || appealStatus === 'REVERSED') return { key: 'reversed', label: tr('sReversed'), note: tr('nReversed') };
  if (appealStatus === 'UPHELD') return { key: 'upheld', label: tr('sUpheld'), note: tr('nUpheld') };
  if (APPEAL_OPEN.includes(appealStatus)) return { key: 'appealing', label: tr('sAppealing'), note: tr('nAppealing') };
  if (status === 'ACTIVE') return { key: 'active', label: tr('sActive'), note: tr('nActive') };
  if (status === 'EXPIRED') return { key: 'expired', label: tr('sExpired'), note: '' };
  return { key: 'unknown', label: tr('sUnknown'), note: '' };
}

function enforcementRows(items) {
  if (!Array.isArray(items)) return null;
  const byId = new Map();
  for (const row of items) {
    if (!row || typeof row !== 'object' || Array.isArray(row)) return null;
    const id = positiveId(row.id);
    if (!id) return null;
    const appealId = positiveId(row.appeal_id);
    const prev = byId.get(id);
    // 同一处置取最新一条申诉(appeal_id 最大),没有申诉的行不覆盖已有申诉行
    if (prev && (!appealId || (prev.appealId && prev.appealId > appealId))) continue;
    byId.set(id, { row, appealId });
  }
  return Array.from(byId.values()).sort((a, b) => Number(b.row.id) - Number(a.row.id)).map(({ row, appealId }) => {
    const status = text(row.status).toUpperCase();
    const appealStatus = appealId ? text(row.appeal_status).toUpperCase() : '';
    const state = stateOf(status, appealStatus);
    const type = text(row.enforcement_type).toUpperCase();
    return {
      id: positiveId(row.id),
      typeText: TYPE_KEY[type] ? tr(TYPE_KEY[type]) : tr('tDefault'),
      targetText: positiveId(row.post_id) ? tr('postAction') : tr('accountAction'),
      timeText: timeText(row.create_time),
      endText: timeText(row.ends_at),
      stateKey: state.key,
      stateLabel: state.label,
      stateNote: state.note,
      decisionReason: state.key === 'upheld' || state.key === 'reversed' ? text(row.decision_reason) : '',
      canAppeal: status === 'ACTIVE' && !appealStatus,
    };
  });
}

module.exports = { enforcementRows, stateOf, TYPE_TEXT };
