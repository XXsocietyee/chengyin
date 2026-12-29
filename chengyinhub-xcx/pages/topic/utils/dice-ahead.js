// 开了掷骰的主题：先在后台把骰子的分包取下来，进游戏不用等。没开的不取。返回取了没有。
// 小程序只有 require.async 能按需取普通分包：wx.preDownloadSubpackage 只管 worker 分包，preloadRule 只能写死在 app.json。
function diceAhead(on) {
  if (!on || typeof require.async !== 'function') return false;
  require.async('../../playrun/entry.js').catch(() => {});   // 没取到不要紧，进了游戏还会再取
  // 直接打开主题可能没经过首页。只在 Wi-Fi 上提前取正文，两个包互不依赖。
  if (typeof wx !== 'undefined' && wx.getNetworkType) wx.getNetworkType({ success: (r) => {
    if (r.networkType === 'wifi') require.async('../../play/utils/reading-motion.js').catch(() => {});
  } });
  return true;
}
/** 手里这张掷骰票第一次点就能飞：票的分包、骰子的分包、图、故事页的分包都先取 */
function ticketFetch(lookJson) {
  if (typeof require.async !== 'function') return;
  require.async('../../../subpackagePass/enter/ahead.js').then((m) => m.fetch(lookJson)).catch(() => {});   // 没取到不要紧，进票夹还会再取
}
let asked = '';
/** 首页空下来：登录了的看一眼票夹里有没有还没开局的掷骰票，有才取，没有一个分包都不多下。一个人一次打开只问一次 */
function ticketAhead(app) {
  const who = String((app.getUserID && app.getUserID()) || '');
  if (!who || asked === who) return;
  asked = who;
  app.sendRequest({ hideLoading: true, autoErrorToast: false, url: '/api/registration/list', method: 'POST', data: { owner_type: 1, pageNum: 1, pageSize: 10 },
    success: (r) => {
      const rows = (r && Number(r.code) === 200 && r.data && r.data.rows) || [];
      const t = (Array.isArray(rows) ? rows : []).find((x) => x && Number(x.registrationStatus) === 2 && x.topicCompleted !== true && ((x.cmsTopic || {}).diceOn === true));
      if (t) ticketFetch(t.cmsTopic.lookJson);
    }, fail: () => { asked = ''; } });
}
/** 主题详情的 journeyRules（字符串）里开没开掷骰 */
function diceOn(info) {
  try { const r = info.journeyRules, d = (typeof r === 'string' ? JSON.parse(r) : r).diceRun; return !!d && d.enabled === true; } catch (e) { return false; }
}
module.exports = { diceAhead, diceOn, ticketAhead, ticketFetch };
