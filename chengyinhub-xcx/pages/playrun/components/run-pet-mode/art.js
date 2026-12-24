/* 图的代号 → 地址。平时用下面这个 BASE；data.art = {base, ext, map} 能换掉它，base 给空串就是不要图
   map 里有就用 map（'o:clock': 地址），没有就按 base + 哪一套 + '/o-clock' + ext 拼。tools/run-assets/pet-props 导出的就这么放。
   哪一套：画在地上的跟着地面走（纸地 paper、雪地 snow、夜里 night，灯不一样）；按钮和故事角落头顶那张用 pic。 */
const BASE = require('../../skins/assets-manifest.js').PROP_BASE || '';   // 地址只写在那一处，换图就换新前缀
const { ASK } = require('./parts.js');
const SET = { paper: 'paper', survival: 'snow', cyber: 'night', stardust: 'night' };
/* 真正的文件名：地上的纸用长边 600 的那张，举到眼前才不糊；「问」那一套（@12）没单拍的借 @15 */
const file = (id, ground) => (ground && id.slice(0, 2) === 'c:' ? id + '@600' : id.replace(/^(o:([a-z]+).*)@12$/, (m, a, k) => (ASK[k] ? m : a + '@15'))).replace(':', '-');
function src(art, id, set) {
  if (!id) return ''; const a = art || {}; if (a.map && a.map[id]) return a.map[id];
  const base = a.base == null ? BASE : a.base; return base ? base.replace(/\/?$/, '/') + (SET[set] || set || 'pic') + '/' + file(id, set && set !== 'pic') + (a.ext || '.webp') : '';
}
module.exports = { src, SET, BASE };
