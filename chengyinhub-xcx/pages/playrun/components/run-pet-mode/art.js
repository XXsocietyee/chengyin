/* 图的代号 → 地址。地址从外面注入：data.art = {base, ext, map}
   map 里有就用 map（'o:clock': 地址），没有就按 base + 哪一套 + '/o-clock' + ext 拼。tools/run-assets/pet-props 导出的就这么放。
   哪一套：画在地上的跟着地面走（纸地 paper、雪地 snow、夜里 night，灯不一样）；按钮和故事角落头顶那张用 pic。 */
const SET = { paper: 'paper', survival: 'snow', cyber: 'night', stardust: 'night' };
function src(art, id, set) {
  if (!id) return ''; const a = art || {}; if (a.map && a.map[id]) return a.map[id];
  return a.base ? a.base.replace(/\/?$/, '/') + (SET[set] || set || 'pic') + '/' + id.replace(':', '-') + (a.ext || '.webp') : '';
}
module.exports = { src, SET };
