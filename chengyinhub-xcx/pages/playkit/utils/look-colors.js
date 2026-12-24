// 按 pages/play/utils 生成,只留本分包用到的部分;别手改,跑 scripts/gen-shared-copies.js --write
// 外观主色的 JS 镜像(l-icons 2026-11-11):章节门画布画圆点章节号 / 章节印要用外观主色 --lk-a 与墨色 --lk-ink,
// 画布读不到 CSS 变量,所以把 pages/play/look-tokens.wxss 里四种外观 × 五种配色的 a / ink / bg 逐字抄成一份。
// tests/unit/l-icons-20261111.test.js 从 wxss 重新解析并与这里逐项比对,改 wxss 必须同步改这里。
// gen:look-palettes BEGIN colors (scripts/gen-look-palettes.js 生成,勿手改)
var LOOK_COLORS = {
  STARDUST: { DEFAULT: { a: '#E9E2D0', ink: '#F2F2F0', bg: '#0A0A0A' }, BLUE: { a: '#DCE8D2', ink: '#F2F4EF', bg: '#0E1914' }, RED: { a: '#FFB8AC', ink: '#FFF4F5', bg: '#2A0E12' }, YELLOW: { a: '#F2D58A', ink: '#FFFBEF', bg: '#2A2208' }, WHITE: { a: '#111318', ink: '#111318', bg: '#F5F6F8' }, XMAS: { a: '#F2E6CF', ink: '#F4F6FC', bg: '#1A2550' } },
  PAPER: { DEFAULT: { a: '#D9A93F', ink: '#EEE6D2', bg: '#1C1A18' }, BLUE: { a: '#521811', ink: '#2A1E12', bg: '#B08C62' }, RED: { a: '#B02C24', ink: '#2A2420', bg: '#F2EAD8' }, YELLOW: { a: '#8A2B1C', ink: '#2E2416', bg: '#E4D0A6' }, WHITE: { a: '#B0302A', ink: '#1F1C18', bg: '#F4F0E6' } },
  SURVIVAL: { DEFAULT: { a: '#A99BFF', ink: '#E4E7E9', bg: '#0E1012' }, BLUE: { a: '#F2CF63', ink: '#EAF0E6', bg: '#111A14' }, RED: { a: '#7FE6C4', ink: '#F3E3E0', bg: '#1C0A0A' }, YELLOW: { a: '#8FD3FF', ink: '#FFF2DC', bg: '#2A1D0C' }, WHITE: { a: '#185F6D', ink: '#14202B', bg: '#E3E9EE' } },
  CYBER: { DEFAULT: { a: '#F3E600', ink: '#ECEBE4', bg: '#0B0B0F' }, BLUE: { a: '#9FD0FF', ink: '#EEF2F6', bg: '#1C2128' }, RED: { a: '#FF9E7A', ink: '#FFF1EC', bg: '#2A2442' }, YELLOW: { a: '#FFB347', ink: '#FFEBDD', bg: '#2A1712' }, WHITE: { a: '#FF7481', ink: '#FFFFFF', bg: '#1A2230' } },
};
// gen:look-palettes END colors
// 开了掷骰的主题换的主色和底(look.dice)
// gen:look-palettes BEGIN dice (scripts/gen-look-palettes.js 生成,勿手改)
var DICE_A = { SURVIVAL: { DEFAULT: '#FF8A3D', BLUE: '#FFB35C', WHITE: '#D4561E' }, PAPER: { BLUE: '#8E2A1E' } };
var DICE_BG = { PAPER: { BLUE: '#D2B286' } };
// gen:look-palettes END dice
// 老主题(没选过外观)的章节门:回落原型深色(chapter-flip/index.wxss .cf 的 #1F1F21 / #F5F5F2),主色用原来的金
var LEGACY = { a: '#F1C94B', ink: '#F5F5F2', bg: '#1F1F21' };
/** look = { style, palette, legacy, dice } (theme-look.normalizeLook 的产物);palette 没设或读不懂按 DEFAULT。 */
function colorsFor(look) {
  if (!look || look.legacy || !look.style) return LEGACY;
  var st = LOOK_COLORS[String(look.style).toUpperCase()];
  if (!st) return LEGACY;
  var key = String(look.palette || 'DEFAULT').toUpperCase(), c = st[key] || st.DEFAULT;
  var own = String(look.style).toUpperCase(), hit = st[key] ? key : 'DEFAULT', a = look.dice && (DICE_A[own] || {})[hit];
  return a ? { a: a, ink: c.ink, bg: (DICE_BG[own] || {})[hit] || c.bg } : c;
}
/** 相对亮度(WCAG):'#RRGGBB' -> 0..1。 */
function luminance(hex) {
  var n = parseInt(String(hex || '').replace('#', ''), 16) || 0;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].reduce(function (sum, v, i) {
    v /= 255; v = v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    return sum + v * [0.2126, 0.7152, 0.0722][i];
  }, 0);
}
module.exports = { colorsFor: colorsFor, luminance: luminance };
