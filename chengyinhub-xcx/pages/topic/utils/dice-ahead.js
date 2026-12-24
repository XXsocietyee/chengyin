// 开了掷骰的主题：先在后台把骰子的分包取下来，进游戏不用等。没开的不取。返回取了没有。
// 小程序只有 require.async 能按需取普通分包：wx.preDownloadSubpackage 只管 worker 分包，preloadRule 只能写死在 app.json。
function diceAhead(on) {
  if (!on || typeof require.async !== 'function') return false;
  require.async('../../playrun/entry.js').catch(() => {});   // 没取到不要紧，进了游戏还会再取
  return true;
}
/** 主题详情的 journeyRules（字符串）里开没开掷骰 */
function diceOn(info) {
  try { const r = info.journeyRules, d = (typeof r === 'string' ? JSON.parse(r) : r).diceRun; return !!d && d.enabled === true; } catch (e) { return false; }
}
module.exports = { diceAhead, diceOn };
