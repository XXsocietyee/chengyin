/* 图的代号 → 地址。地址从外面注入：data.art = {base, ext, map}
   map 里有就用 map（'o:clock': 地址），没有就按 base + 'o-clock' + ext 拼。tools/run-assets/pet-props 导出的就这么放。 */
function src(art, id) {
  if (!id) return ''; const a = art || {}; if (a.map && a.map[id]) return a.map[id];
  return a.base ? a.base.replace(/\/?$/, '/') + id.replace(':', '-') + (a.ext || '.webp') : '';
}
module.exports = { src };
