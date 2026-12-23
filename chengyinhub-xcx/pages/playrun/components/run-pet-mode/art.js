/* 图的代号 → 地址。地址从外面注入：data.art = {base, ext, map}
   map 里有就用 map（'o:clock': 地址），没有就按 base + 'o-clock' + ext 拼。M4-b 导出的那一批就这么放。 */
const drop = require('./icons.js').drop;
function src(art, id) {
  if (!id) return ''; if (id === 'x:drop') return drop; const a = art || {}; if (a.map && a.map[id]) return a.map[id];
  return a.base ? a.base.replace(/\/?$/, '/') + id.replace(':', '-') + (a.ext || '.webp') : '';
}
/* 宠物切图里的一格，照片和影子用：art.pet 是切图的底址，按 <宠物>/<动作>@stage.webp 取。st 摆在一个只露一格的框里 */
const { CLIP, COLS, frameAt } = require('../run-pet/clips.js');
function cell(art, pet, name, frame, ms) {
  const c = CLIP[name] || CLIP.idle, f = frame == null ? frameAt(name, ms || 0) : frame, rows = Math.ceil(c.n / COLS); if (!art || !art.pet) return null;
  return { src: art.pet.replace(/\/?$/, '/') + pet + '/' + name + '@stage' + (art.ext || '.webp'), st: 'width:' + COLS * 100 + '%;height:' + rows * 100 + '%;left:-' + f % COLS * 100 + '%;top:-' + Math.floor(f / COLS) * 100 + '%' };
}
module.exports = { src, cell };
