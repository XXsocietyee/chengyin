// 业主 2026-12-13:圣诞颂歌先开售(开售时间在服务端),游戏 12 月 15 日 00:00(北京时间)才开;没到时票夹「开始游戏」置灰并倒计时。
const OPEN_AT = Date.UTC(2026, 11, 14, 16); // 2026-12-15 00:00 +08:00
const MIN = 9920001, MAX = 9923100; // 与 pages/play/utils/xmas-topics.js 同一段 id,主题号每条路线隔 100
function isCarol(id) { const n = Number(id); return n >= MIN && n <= MAX && (n - MIN) % 100 === 0; }
function closed(id, now) { return isCarol(id) && (now === undefined ? Date.now() : now) < OPEN_AT; }
function countdown(now) {
  const m = Math.ceil((OPEN_AT - (now === undefined ? Date.now() : now)) / 60000);
  if (m <= 0) return '';
  const d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), mm = m % 60;
  return d ? '还有 ' + d + ' 天 ' + h + ' 小时' : h ? '还有 ' + h + ' 小时 ' + mm + ' 分' : '还有 ' + mm + ' 分钟';
}
module.exports = { OPEN_AT, OPEN_DAY: '12月15日', isCarol, closed, countdown };
