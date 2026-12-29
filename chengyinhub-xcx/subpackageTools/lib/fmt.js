// L16 城市日课的纯展示换算(契约 docs/delivery/r17/L16-contract.md §1 §3 §4);作者漏斗在 subpackageA/utils/topic-funnel.js
const n = v => Math.max(0, Math.floor(Number(v) || 0));
// 秒 → 「3天4小时」「4小时5分」「5分」
function countdown(sec) {
  const s = n(sec), d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60);
  return d ? d + '天' + h + '小时' : h ? h + '小时' + m + '分' : m + '分';
}
// 作答后每个选项的态:ok = 正确答案,no = 自己选错的那项;作答前全空
function options(q, r) {
  return ((q && q.options) || []).map(o => ({ id: o.id, text: o.text,
    st: !r ? '' : o.id === r.correctOptionId ? 'ok' : o.id === r.optionId ? 'no' : '' }));
}
// 连签:冻结卡显示 ❄ x/2,只取最近 8 周
function streak(s) {
  if (!s) return null;
  const max = n(s.freezeMax) || 2;
  return { current: n(s.current), best: n(s.best), done: !!s.thisWeekDone,
    freeze: '❄ ' + Math.min(n(s.freezes), max) + '/' + max,
    weeks: (s.weeks || []).slice(-8).map(w => ({ k: w.weekKey, s: String(w.state || 'MISS').toLowerCase() })) };
}
// 节日日历:进行中 + 倒计时;即将到来只显示开始的月日
function festival(c) {
  if (!c) return null;
  const md = t => { const m = /^\d{4}-(\d{2})-(\d{2})/.exec(t || ''); return m ? Number(m[1]) + '月' + Number(m[2]) + '日' : ''; };
  const a = c.active;
  return { active: a ? { name: a.name, left: countdown(a.endsInSec) } : null,
    up: (c.upcoming || []).map(u => ({ key: u.key, name: u.name, date: md(u.startAt) })) };
}
// 读写都走 app.sendRequest;code 200 才 resolve,其余把服务端回包(含 msg)交给 reject
function req(app, url, data, method) {
  return new Promise((ok, no) => app.sendRequest({ url, data, method: method || 'GET', hideLoading: true, autoErrorToast: false,
    header: { 'Content-Type': 'application/json' }, success: r => r && r.code == 200 ? ok(r.data) : no(r || {}), fail: (r, status) => no(Number(status) === 404 ? { code: 404 } : r || {}) }));
}
module.exports = { countdown, options, streak, festival, req };
