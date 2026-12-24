'use strict';
/**
 * 节日覆盖层客户端(r17-L16 契约 §1;玩法分包,游玩页 require.async 按需取,不占 pages/play 体积)。开局读一次 GET /api/festival/overlay?topicId=&city=(失败不提示);
 * 生效时:顶栏一枚节日徽章 + 倒计时;进局 / 到站成功 / 通关三处在「节日旁白条」里出一句,不进剧情正文。
 */
const MOMENTS = ['enter', 'checkin_success', 'finish'];
const LINE_MS = 6000;

function left(sec) {
  const s = Number(sec);
  if (!(s > 0)) return '';
  if (s >= 86400) return Math.floor(s / 86400) + ' 天';
  if (s >= 3600) return Math.floor(s / 3600) + ' 小时';
  return Math.max(1, Math.floor(s / 60)) + ' 分钟';
}

/** 回包 → { name, badge, lines } | null(未生效 / 读不懂) */
function view(res) {
  const d = res && Number(res.code) === 200 ? res.data : null;
  const a = d && d.active;
  if (!a || !a.name) return null;
  const src = d.lines || a.lines || {};
  const lines = {};
  MOMENTS.forEach((m) => { lines[m] = (Array.isArray(src[m]) ? src[m] : []).filter((t) => typeof t === 'string' && t.trim()); });
  const rest = left(a.endsInSec);
  return { name: String(a.name), badge: String(a.name) + (rest ? ' · 剩 ' + rest : ''), lines };
}

/** 这一时机的第 n 句(轮着取) */
function lineOf(v, moment, n) {
  const list = v && v.lines[moment];
  return list && list.length ? list[(Number(n) || 0) % list.length] : '';
}

/** 读一次覆盖层;生效后在页面上挂 _festLine(moment)(index.js 在到站完成 / 通关处调),并出徽章与进局台词。失败什么都不变 */
function attach(page, req, topicId, city) {
  return Promise.resolve(req('/api/festival/overlay', 'GET', city ? { topicId, city } : { topicId }, undefined, true, 1)).then((res) => {
    const v = view(res);
    if (!v || page._playDisposed) return;
    let n = 0;
    page._festLine = (moment) => {
      const text = lineOf(v, moment, n++);
      if (!text || page._playDisposed) return;
      clearTimeout(page._festT);
      page.setData({ festLine: text });
      page._festT = setTimeout(() => { if (!page._playDisposed) page.setData({ festLine: '' }); }, LINE_MS);
    };
    page.setData({ festBadge: v.badge });
    page._festLine('enter');
  }).catch(() => {});
}

module.exports = { view, lineOf, left, attach, MOMENTS };
