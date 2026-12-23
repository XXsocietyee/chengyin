// 掷骰时顶栏的字后面那条淡影（网页 stage.js:63 shade）：字和头顶那一条天差不到 4.8 倍，就往反方向压，压到够为止，最多六成。
const { lum, contrast, mix } = require('../skins/color.js');

/** ink 字色，top 头顶那一条的平均色，都是 [r,g,b]。不用压是空的 */
const hex = (c) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
function shadeOf(ink, top) {
  const i = hex(ink), t = hex(top), v = lum(i) > 0.4 ? 0 : 255, to = hex([v, v, v]);   // 往黑或往白压
  let a = 0;
  while (a < 0.6 && contrast(i, mix(t, to, a)) < 4.8) a += 0.02;
  if (!a) return '';
  const c = [v, v, v].join(',');
  return `background-image:linear-gradient(rgba(${c},${a.toFixed(2)}) 50.5%,rgba(${c},0))`;   // 高 190，96 像素以上全压
}

module.exports = { shadeOf };
