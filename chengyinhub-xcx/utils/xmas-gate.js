// 圣诞颂歌的时间与城市(主包,票夹 / 首页 / 游玩页 / 城市页共用,纯函数)。
// 业主 2026-12-13:先开售(开售时间在服务端),游戏 12 月 15 日 00:00(北京时间)才开;没到时票夹「开始游戏」置灰并倒计时。
// 同日:结局在天黑后(17:30)才能选;21:00 以后走完多一段「钟敲十二下」;平安夜 21:00 全国一起听钟声。
const OPEN_AT = Date.UTC(2026, 11, 14, 16); // 2026-12-15 00:00 +08:00
const MIN = 9920001, MAX = 9923100; // 与 pages/play/utils/xmas-topics.js 同一段 id,主题号每条路线隔 100
const DUSK_MIN = 17 * 60 + 30;      // 手机本地 17:30
const NIGHT_HOUR = 21;
const CITY_BY_CODE = { 310100: '上海', 810000: '香港', 820000: '澳门', 110100: '北京', 440300: '深圳', 440100: '广州', 510100: '成都', 370200: '青岛', 120100: '天津', 610100: '西安' };
function isCarol(id) { const n = Number(id); return n >= MIN && n <= MAX && (n - MIN) % 100 === 0; }
function closed(id, now) { return isCarol(id) && (now === undefined ? Date.now() : now) < OPEN_AT; }
function span(m) {
  const d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), mm = m % 60;
  return d ? d + ' 天 ' + h + ' 小时' : h ? h + ' 小时 ' + mm + ' 分' : mm + ' 分钟';
}
function countdown(now) {
  const m = Math.ceil((OPEN_AT - (now === undefined ? Date.now() : now)) / 60000);
  return m > 0 ? '还有 ' + span(m) : '';
}
function minutesOfDay(d) { return d.getHours() * 60 + d.getMinutes(); }
/** 结局在天黑后才能选:没到 17:30 返回「还有多久」,到了返回 '' */
function duskLeft(date) {
  const m = DUSK_MIN - minutesOfDay(date || new Date());
  return m > 0 ? span(m) : '';
}
function isNight(date) { return (date || new Date()).getHours() >= NIGHT_HOUR; }
/** 平安夜 21:00–21:10 是全国一起听钟声的那十分钟 */
function bellTime(date) {
  const d = date || new Date(), m = minutesOfDay(d);
  return d.getMonth() === 11 && d.getDate() === 24 && m >= NIGHT_HOUR * 60 && m < NIGHT_HOUR * 60 + 10;
}
function cityName(code) { return CITY_BY_CODE[Number(code)] || ''; }

/* 游玩页的三个动作(放主包,不占 pages/play 体积) */
/** 走完的树报一次点亮;同一局同一棵本页只报一次,服务端也只记一次 */
function light(page, run, nodes) {
  if (!run) return;
  const sent = page._xmasLit = page._xmasLit || {};
  (nodes || []).filter((n) => n && n.done && !sent[run + ':' + n.nodeId]).forEach((n) => {
    sent[run + ':' + n.nodeId] = true;
    getApp().sendRequest({ url: '/api/xmas-card/light', method: 'POST', hideLoading: true, silentError: true, data: { routeSessionId: run, nodeId: n.nodeId } });
  });
}
/** 结局 17:30 后才能选:没到点提示还有多久,返回 true = 拦下 */
function duskBlocked(toast, date) {
  const left = duskLeft(date);
  if (left) toast('天黑以后再做这个选择 · 17:30 开放，还有 ' + left);
  return !!left;
}
const BELL_URL = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/xfer-20261207/xmas/audio/bell-eve.mp3';   // 公有领域录音
const BELL_KEY = 'cy_xmas_bell_day';
/** 平安夜 21:00:正在走圣诞颂歌的人一起听见钟声。每台手机一年一次;关了背景音乐只出字 */
function bell(toast, sound, date) {
  const d = date || new Date();
  if (!bellTime(d)) return;
  const day = d.getFullYear() + '-12-24';
  try { if (wx.getStorageSync(BELL_KEY) === day) return; wx.setStorageSync(BELL_KEY, day); } catch (e) { return; }
  toast('平安夜 21:00 · 全国的圣诞颂歌此刻一起敲钟');
  if (!sound || typeof wx.createInnerAudioContext !== 'function') return;
  const a = wx.createInnerAudioContext();
  a.src = BELL_URL;
  a.onEnded(() => a.destroy());
  a.onError(() => a.destroy());
  a.play();
}
module.exports = { OPEN_AT, OPEN_DAY: '12月15日', BELL_URL, isCarol, closed, countdown, duskLeft, isNight, bellTime, cityName, light, duskBlocked, bell };
