'use strict';
// 一条线路照真城市做的那段片子：开场飞行播它，结局后的路线图拿它最后一格（不带线的那张）当底。配置在片子自己的清单里（upload/finale-film/list-1/<线路>.json 的 film，只有开了掷骰的线取），这里不认得哪条线。
//   清单：film: { "<外观>-<配色>": { video 带线那条, first 第一格, last 最后一格, map 最后一格不带线和站牌的那张, camera 每格的位置 } }，小写，没设配色写 default；文件写名字（和清单同一个目录）或整条 https 地址。
//   外观、配色对不上就当没有。进页两份清单都到了就开始下，五样各下各的；先整段下到手机里再播，播的时候不靠网。
//   下好的记在 L.film：{ key, src, first, last, map, end }，少哪样就没有哪个键。开场要 src first last，路线图要 map end。
const keyOf = (look, pal) => String(look || 'stardust').toLowerCase() + '-' + String(pal || 'default').toLowerCase();
const spot = (p) => Array.isArray(p) && p.length === 2 && p.every((v) => typeof v === 'number' && v >= 0 && v <= 1);

/** camera 的最后一格 → { route: [[x, y]…], at: 每站是 route 的第几个点, len: 多少米 }，0～1。缺一样、有一站出了画面、站不在线上，都回 null：宁可不用，不放错 */
function endOf(c) {
  const f = c && Array.isArray(c.cam) && c.cam[c.cam.length - 1], r = f && f.route, s = f && f.stops, ra = c && c.routeAt, sa = c && c.stopAt;
  if (![r, s, ra, sa].every(Array.isArray) || s.length < 2 || r.length < 2 || ra.length !== r.length || sa.length !== s.length || !r.every(spot) || !s.every(spot)) return null;
  const at = sa.map((d) => ra.reduce((b, v, i) => (Math.abs(v - d) < Math.abs(ra[b] - d) ? i : b), 0));
  if (at.some((k, i) => (i && k <= at[i - 1]) || Math.hypot(r[k][0] - s[i][0], r[k][1] - s[i][1]) > 0.03)) return null;
  return { route: r.map((p) => p.map((v) => +v.toFixed(4))), at, len: ra[ra.length - 1] };
}

/** 进页拿到清单以后叫一次。L 是这条线的布局，base 是片子清单所在的目录 */
function fetchFilm(look, L, base) {
  const all = L.film, key = keyOf((look || {}).style, (look || {}).palette), it = all && all[key]; L.film = null;
  if (!it) return;
  const out = L.film = { key }, url = (n) => (/^https?:/.test(n) ? n : base + n), none = () => {};
  ['first', 'last', 'map'].forEach((k) => { if (it[k]) wx.getImageInfo({ src: url(it[k]), success: (r) => { if (r && r.path) out[k] = r.path; }, fail: none }); });
  if (it.camera) wx.request({ url: url(it.camera), dataType: 'json', success: (r) => { const end = r.statusCode === 200 && endOf(r.data); if (end) out.end = end; }, fail: none });
  // 下回来的可能是一页报错的字：看一眼头上是不是 mp4，不是就不播
  if (it.video && it.first) wx.downloadFile({ url: url(it.video), success: (r) => { if (r.statusCode !== 200) return; const src = r.tempFilePath; wx.getFileSystemManager().readFile({ filePath: src, position: 4, length: 4, encoding: 'ascii', success: (h) => { if (h.data === 'ftyp') out.src = src; }, fail: none }); }, fail: none });
}
/** 开场能不能播：三样都在手机里，外观、配色也对 */
const ready = (f, look, pal) => !!(f && f.src && f.first && f.last && f.key === keyOf(look, pal));
module.exports = { keyOf, endOf, fetchFilm, ready };
