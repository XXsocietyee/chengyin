'use strict';
// r17 L15 集合点(纯函数):GET /api/play/encounter 的 rendezvous → 集合卡。队伍面板的视图在 pages/playkit/utils/team-social.js。

const text = (v) => (typeof v === 'string' ? v.trim() : '');
const int = (v) => (Number.isSafeInteger(v) ? v : 0);

/** encounter.rendezvous → 集合卡;已开(到齐 / 等满)且有正文时给 reveal。 */
function meetView(r) {
  if (!r || typeof r !== 'object') return null;
  const waiting = (Array.isArray(r.waiting) ? r.waiting : []).map(text).filter(Boolean);
  if (r.open === true) {
    const title = text(r.title), body = text(r.body);
    return title || body ? { open: true, title, body, note: r.timedOut ? '等满时间了，先到的人先看' : '' } : null;
  }
  const sec = int(r.waitSeconds);
  return { open: false, title: '集合点 · ' + int(r.arrived) + '/' + int(r.total) + ' 人已到',
    body: waiting.length ? '还在路上：' + waiting.join('、') : '', note: sec > 0 ? '最多再等 ' + Math.ceil(sec / 60) + ' 分钟' : '' };
}

module.exports = { meetView };
