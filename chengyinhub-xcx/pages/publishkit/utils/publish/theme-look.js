// 主题画面风格（look）：一个主题选一种风格 + 这种风格自己的几项参数 + 转场 + 故事流字体。
//
// 存在 cms_topic.look_json，形如
//   {"style":"CYBER","params":{"neon":"YELLOW_CYAN","current":"MID","glitch":"TRANSITION"},"transition":"AUTO","storyFont":"HAND"}
// 未配置 / 读不懂的值一律回落默认（星尘 + 光圈 + 手写），老主题看到的仍是原来的样子。
//
// ⚠️ 取值域与后端 ThemeLook.java 是同一份口径，改一边必须改另一边。
// 主包已满，这份文件在 pages/play/utils 与 pages/publish/utils/publish 各留一份逐字相同的副本，
// tests/unit/theme-look.test.js 钉住一致。

var STYLES = [
  { value: 'STARDUST', label: '星尘', transition: 'IRIS',
    params: [
      { key: 'density', label: '浮尘', options: [['SPARSE', '稀'], ['NORMAL', '中'], ['DENSE', '密']], def: 'NORMAL' },
      { key: 'drift', label: '飘动', options: [['SLOW', '慢'], ['NORMAL', '中'], ['FAST', '快']], def: 'SLOW' },
      { key: 'tone', label: '光色', options: [['WHITE', '白'], ['WARM', '暖'], ['COOL', '冷']], def: 'WHITE' },
    ] },
  { value: 'PAPER', label: '纸本', transition: 'PAGE',
    params: [
      { key: 'paper', label: '纸张', options: [['KRAFT', '牛皮纸'], ['XUAN', '宣纸'], ['CARD', '深色卡纸']], def: 'KRAFT' },
      { key: 'grain', label: '纸纹', options: [['LIGHT', '轻'], ['MEDIUM', '中'], ['HEAVY', '重']], def: 'MEDIUM' },
      { key: 'stamp', label: '印章', options: [['VERIFIED', '已核实'], ['VISITED', '到此一游'], ['SEAL', '朱文方印']], def: 'VERIFIED' },
    ] },
  { value: 'SURVIVAL', label: '末世', transition: 'GUST',
    params: [
      { key: 'climate', label: '天气', options: [['CLEAR', '晴'], ['RAIN', '雨'], ['STORM', '雷暴'], ['SAND', '沙尘暴'], ['SNOW', '雪'], ['FOG', '雾']], def: 'RAIN' },
      { key: 'volatility', label: '变化', options: [['CALM', '平稳'], ['SHIFTING', '多变'], ['VIOLENT', '剧烈']], def: 'SHIFTING' },
      { key: 'edge', label: '屏幕边缘', options: [['HP', '跟随体力'], ['FIXED', '固定'], ['OFF', '关闭']], def: 'HP' },
    ] },
  { value: 'CYBER', label: '城市', transition: 'SURGE',   // audit AU-X9:原型 core.js:28 / panel.js 叫「城市」
    params: [
      { key: 'neon', label: '霓虹', options: [['YELLOW_CYAN', '黄青'], ['CYAN_PINK', '青粉'], ['RED_CYAN', '红青']], def: 'YELLOW_CYAN' },
      { key: 'current', label: '电流', options: [['LOW', '弱'], ['MID', '中'], ['HIGH', '强']], def: 'MID' },
      { key: 'glitch', label: '故障', options: [['TRANSITION', '只在转场'], ['OFF', '关闭']], def: 'TRANSITION' },
    ] },
];

// 转场：全部是“盖上 → 换内容 → 揭开”两段式，换内容发生在完全盖住的那一刻
var TRANSITIONS = [
  ['AUTO', '跟随风格'], ['FADE', '淡出'], ['IRIS', '光圈'], ['PAGE', '翻页'], ['WIPE', '擦除'],
  ['SHUTTER', '百叶'], ['PIXEL', '像素'], ['WARP', '跃迁'], ['GUST', '风刮'], ['STATIC', '调频'],
  ['GLITCH', '故障'], ['SURGE', '电流'], ['INK', '墨晕'], ['CURTAIN', '幕布'], ['ZOOM', '推近'],
];

var STORY_FONTS = [
  // theme-settings-1208:HAND 在已配外观的阅读页(.chfull.is-proto)就是原型每种外观自己的正文字体 —— 星尘 / 末世 / 城市系统无衬线,纸本楷体
  // (原型 v4.css .ln var(--ui)、games.css 纸本 CY WenKai);名字照实叫「跟随风格」,存的值不变,老主题照旧。
  ['HAND', '跟随风格'], ['SONG', '宋体'], ['KAI', '楷体'], ['HEI', '黑体'], ['BOLD', '粗斜'],
];
// 主题配色(2026-10-30 业主:原「章节配色」提到主题层并改名):与章节配色同一套五档,每种风格把这五档映射成自己的底色。
// 不设 = 各章沿用自己的章节配色,老主题外观不变。
var PALETTES = [['DEFAULT', '黑'], ['BLUE', '松绿'],   // audit AU-X9:原型 panel.js P_PALS 蓝档叫「松绿」
  ['RED', '红'], ['YELLOW', '黄'], ['WHITE', '白']];
// xfer-20261207(业主决定 1):五档在每种风格里叫法不同 —— 纸本是五种真纸,末世是天气色,夜城是一天的时段(原型 palettes.js PAL_LABELS)。末世红档在 weather.js 里改叫雨。
var PALETTE_LABELS = {
  STARDUST: { DEFAULT: '黑', BLUE: '松绿', RED: '红', YELLOW: '黄', WHITE: '白', XMAS: '圣诞' },
  PAPER: { DEFAULT: '乌金笺', BLUE: '牛皮纸', RED: '红格信笺', YELLOW: '旧纸', WHITE: '宣纸' },
  SURVIVAL: { DEFAULT: '雷暴', BLUE: '雪', RED: '雨', YELLOW: '晴', WHITE: '雾' },
  CYBER: { DEFAULT: '夜晚', BLUE: '阴天', RED: '黎明', YELLOW: '黄昏', WHITE: '白天' },
};
// 第 5 种外观「圣诞」= 星尘 + 配色 XMAS(业主决定 4);XMAS 只对星尘有效,别的风格读到一律丢掉。与 ThemeLook.java 同口径。
var XMAS = 'XMAS';
// 末世:选配色(天气色)时顺手把天气参数换成对应的天气(原型里配色就是天气;这里天气仍是独立参数,作者可以再改)
var SURVIVAL_PALETTE_CLIMATE = { DEFAULT: 'STORM', BLUE: 'SNOW', RED: 'RAIN', YELLOW: 'CLEAR', WHITE: 'FOG' };
// theme-settings-1208:每种外观的子类自有顺序与行名(原型 palettes.js PAL_ORDER、panel.js panelPaint 的 .cp__palh)。
// 星尘照 P_PALS 顺序;城市照 palettes.js(小程序城市底图是 city-bg.js 的五个时段,不是原型 city.js 后来覆盖的三处街景)。
var PALETTE_ORDER = {
  STARDUST: ['DEFAULT', 'BLUE', 'RED', 'YELLOW', 'WHITE'],
  PAPER: ['WHITE', 'RED', 'YELLOW', 'BLUE', 'DEFAULT'],
  SURVIVAL: ['YELLOW', 'BLUE', 'DEFAULT', 'RED', 'WHITE'],
  CYBER: ['WHITE', 'BLUE', 'RED', 'YELLOW', 'DEFAULT'],
};
var PALETTE_HEADS = { STARDUST: '配色', PAPER: '纸', SURVIVAL: '天气', CYBER: '时段' };
/** 某风格的子类行:[{ value, label }],按原型顺序;圣诞不在其中(只属官方圣诞寻树)。 */
function paletteRow(style) {
  var st = String(style || '').toUpperCase();
  var order = PALETTE_ORDER[st] || PALETTE_ORDER.STARDUST;
  return order.map(function (v) { return { value: v, label: paletteLabel(st, v) }; });
}
function paletteHead(style) { return PALETTE_HEADS[String(style || '').toUpperCase()] || PALETTE_HEADS.STARDUST; }
/** 某风格下某档配色的名字(纸本 = 纸名,末世 = 天气,夜城 = 时段)。 */
function paletteLabel(style, palette) {
  var t = PALETTE_LABELS[String(style || '').toUpperCase()] || PALETTE_LABELS.STARDUST;
  return t[String(palette || 'DEFAULT').toUpperCase()] || t.DEFAULT;
}
/** 是不是圣诞外观。 */
function isXmas(look) { var n = normalizeLook(look); return n.style === 'STARDUST' && n.palette === XMAS; }
// 底图(2026-11-22 业主):作者可单独选一套,与 utils/map-style.js KINDS 同口径;不设 = 按风格(纸本 paper、夜城 2077、其余 black)。
var MAPS = [['white', '白'], ['black', '黑'], ['paper', '纸本'], ['2077', '2077']];
// 通用外观项(xfer-20261207,任何主题可配;不设 = 跟随风格),与 ThemeLook.java 同口径
var SKINS = [
  { key: 'gate', label: '章节开场', options: [['STARDUST', '三棱锥'], ['PAPER', '纸页'], ['SURVIVAL', '雾'], ['CYBER', '光点']] },
  { key: 'pop', label: '弹窗', options: [['STARDUST', '液态玻璃'], ['PAPER', '撕纸'], ['SURVIVAL', '雾面玻璃'], ['CYBER', '交通卡']] },
  { key: 'bag', label: '背包', options: [['STARDUST', '星尘'], ['PAPER', '纸本'], ['SURVIVAL', '末世'], ['CYBER', '城市']] },
  { key: 'answer', label: '答对记号', options: [['STARDUST', '流星'], ['PAPER', '印章'], ['SURVIVAL', '雨滴'], ['CYBER', '电线']] },
];
var WEATHERS = [['CLEAR', '晴'], ['RAIN', '雨'], ['STORM', '雷暴'], ['SNOW', '雪'], ['FOG', '雾']];
var PRESS = [['SPRING', '回弹'], ['PLAIN', '轻按']];
var INTRO = [['ON', '开'], ['OFF', '关']];
var COMPANIONS = [['NONE', '不要'], ['CAT', '猫'], ['POSTMAN', '邮差'], ['CLOCK', '大钟'], ['GRANDPA', '爷爷'], ['METER', '电表']];
function skinOf(look, key) { var n = normalizeLook(look); return n[key] || n.style; }
// 每章的时间段(2026-10-30 业主,末世起步;proto-1208 theme 车道:放开到所有风格):按章节顺序存成数组,空串 = 这一章跟随主题时段(tod);只染天光,不画景物。
var TIMES = [['DAWN', '清晨'], ['NOON', '正午'], ['DUSK', '日落'], ['NIGHT', '夜晚']];
var MAX_TIMES = 60;
// 每章的天气(proto-1208 theme 车道,所有风格):按章节顺序,空串 = 这一章跟随主题天气(末世 = 配色的天气)。与 ThemeLook.java weathers 同口径。
// 数组经组件属性 / 路径式 setData 传过来时可能变成 {0:…,1:…}(本项目 DevTools 实测);读时一律还原成数组
function asArray(v) {
  if (Array.isArray(v)) return v;
  if (!v || typeof v !== 'object') return null;
  var keys = Object.keys(v);
  if (!keys.length || !keys.every(function (k) { return /^\d+$/.test(k); })) return null;
  var out = [];
  keys.forEach(function (k) { out[Number(k)] = v[k]; });
  for (var i = 0; i < out.length; i++) if (out[i] === undefined) out[i] = '';
  return out;
}
function chapterList(src, allowed) {
  src = asArray(src);
  if (!src) return null;
  var out = src.slice(0, MAX_TIMES).map(function (t) { t = String(t || '').toUpperCase(); return has(allowed, t) ? t : ''; });
  while (out.length && !out[out.length - 1]) out.pop();
  return out.length ? out : null;
}
/** 第 i 章实际用的天气 / 时段:章节设了用章节的,否则用主题的(weather / tod);都没设 = ''。末世没设天气时由配色决定(proto-world WEATHER_OF)。 */
function chapterLook(look, i) {
  var n = normalizeLook(look), k = Number(i) || 0;
  return {
    weather: (n.weathers && n.weathers[k]) || n.weather || '',
    tod: (n.times && n.times[k]) || n.tod || '',
  };
}
// 故事文字动效(2026-10-30 业主定稿原型 claude.ai/artifact/BRgHjPbXZfe9xhd6QBCwfP v3):每段正文滑进屏幕时播一次。
// 默认「跟随风格」= 按风格的池子逐段轮换(相邻两段不重复);作者也可以在画面风格面板「字体」下面选成一种。
// 逐字类(chars = true)要把一段拆成单字渲染;其余整段做。只用过渡 + 逐字延迟,不新增关键帧。
var TEXT_FX = [
  ['rise', '浮现'], ['type', '打字机', 1], ['ink', '墨晕', 1], ['gather', '聚星', 1], ['glow', '呼吸光'], ['wipe', '擦出'],
  ['drop', '落定', 1], ['wind', '风吹', 1], ['signal', '信号', 1], ['fog', '雾散'], ['neon', '霓虹点亮'], ['scan', '扫描'], ['decode', '解码', 1],
];
var STYLE_TEXT = {
  STARDUST: { title: 'gather', opts: 'rise', pool: ['gather', 'rise', 'glow'] },
  PAPER: { title: 'ink', opts: 'drop', pool: ['type', 'ink', 'drop'] },
  SURVIVAL: { title: 'wind', opts: 'signal', pool: ['wind', 'signal', 'fog', 'drop'] },
  CYBER: { title: 'neon', opts: 'scan', pool: ['decode', 'neon', 'scan', 'wipe'] },
};
/** 第 i 段正文用哪种动效:作者选了一种就全用它;跟随风格时在池子里轮换。 */
function textFxFor(look, i) {
  var n = normalizeLook(look);
  if (n.textFx) return n.textFx;
  var pool = (STYLE_TEXT[n.style] || STYLE_TEXT.STARDUST).pool;
  return pool[((i % pool.length) + pool.length) % pool.length];
}
/** 这种动效要不要拆成单字。 */
function textFxChars(fx) {
  for (var i = 0; i < TEXT_FX.length; i++) if (TEXT_FX[i][0] === fx) return !!TEXT_FX[i][2];
  return false;
}

var DEFAULT_STYLE = 'STARDUST';

function styleOf(value) {
  for (var i = 0; i < STYLES.length; i++) if (STYLES[i].value === value) return STYLES[i];
  return null;
}
function has(list, value) {
  for (var i = 0; i < list.length; i++) if (list[i][0] === value) return true;
  return false;
}
function parse(raw) {
  if (!raw) return {};
  if (typeof raw === 'object') return raw;
  try { var v = JSON.parse(raw); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; }
}

/** 读：任何输入都给出完整、合法的 look（缺的、错的回落默认）。 */
function normalizeLook(raw) {
  var src = parse(raw);
  var style = styleOf(String(src.style || '').toUpperCase()) || styleOf(DEFAULT_STYLE);
  var given = src.params && typeof src.params === 'object' ? src.params : {};
  var params = {};
  style.params.forEach(function (p) {
    var v = String(given[p.key] || '').toUpperCase();
    params[p.key] = has(p.options, v) ? v : p.def;
  });
  var transition = String(src.transition || '').toUpperCase();
  var storyFont = String(src.storyFont || '').toUpperCase();
  var palette = String(src.palette || '').toUpperCase();
  var out = {
    style: style.value,
    params: params,
    transition: has(TRANSITIONS, transition) ? transition : 'AUTO',
    storyFont: has(STORY_FONTS, storyFont) ? storyFont : 'HAND',
  };
  if (has(PALETTES, palette) || (palette === XMAS && style.value === 'STARDUST')) out.palette = palette;
  var map = String(src.map == null ? '' : src.map).toLowerCase();
  if (has(MAPS, map)) out.map = map;
  var textFx = String(src.textFx || '').toLowerCase();
  if (has(TEXT_FX, textFx)) out.textFx = textFx;
  var times = chapterList(src.times, TIMES);
  if (times) out.times = times;
  SKINS.map(function (k) { return [k.key, k.options]; }).concat([['weather', style.value === 'SURVIVAL' ? [] : WEATHERS], ['tod', TIMES], ['press', PRESS], ['intro', INTRO], ['companion', COMPANIONS]])
    .forEach(function (k) { var v = String(src[k[0]] || '').toUpperCase(); if (has(k[1], v)) out[k[0]] = v; });
  var weathers = chapterList(src.weathers, WEATHERS);
  if (weathers) out.weathers = weathers;
  var story = storyOf(src.story);
  if (story) out.story = story;
  return out;
}

/** parity2 2026-12-07 出发前读数(原型 data.js EXTRA / POV):故事年份、领路角色、开场白、视角人物;与后端 ThemeLook.story 同口径。 */
function storyOf(s) {
  if (!s || typeof s !== 'object') return null;
  var out = {};
  var y = parseInt(s.year, 10);
  if (y >= 1 && y <= 9999) out.year = y;
  var guide = String(s.guide || '').trim().slice(0, 12);
  if (guide) out.guide = guide;
  var open = String(s.open || '').trim().slice(0, 80);
  if (open) out.open = open;
  // finale-r7 通关「收下……」/ 卡印记,同 ThemeLook.story
  [['keep', 20], ['mark', 6]].forEach(function (k) { var v = String(s[k[0]] || '').trim().slice(0, k[1]); if (v) out[k[0]] = v; });
  if (asArray(s.povs)) {
    var povs = asArray(s.povs).slice(0, 6).map(function (p) { return String(p || '').trim().slice(0, 8); }).filter(Boolean);
    if (povs.length) out.povs = povs;
  }
  return Object.keys(out).length ? out : null;
}

/** 写：存成紧凑 JSON；与默认完全相同时存空串，老主题不因打开过编辑器就多出一份配置。 */
// audit AU-X3(proto-1208 theme):作者明确选了「星尘」(带 style)就存下来 —— 与默认同值也存,否则玩家页把它当没配外观的老主题(圆点门、无星尘背景)。
// 只有完全没选过风格(没有 style)才存空串。
function serializeLook(look) {
  var n = normalizeLook(look);
  if (!parse(look).style && JSON.stringify(n) === JSON.stringify(normalizeLook(null))) return '';
  return JSON.stringify(n);
}

/** 实际用到的转场（AUTO 换成风格默认）。 */
function resolveTransition(look) {
  var n = normalizeLook(look);
  return n.transition === 'AUTO' ? styleOf(n.style).transition : n.transition;
}

/** 挂在玩家页根节点上的类：look--cyber look-neon--yellow_cyan … story-font--kai */
function lookClass(look) {
  var n = normalizeLook(look), out = ['look--' + n.style.toLowerCase()];
  Object.keys(n.params).forEach(function (k) { out.push('look-' + k + '--' + n.params[k].toLowerCase()); });
  out.push('story-font--' + n.storyFont.toLowerCase());
  if (n.palette) out.push('look-palette--' + n.palette.toLowerCase());
  ['gate', 'pop', 'bag', 'answer', 'weather', 'tod', 'press', 'intro'].forEach(function (k) { if (n[k]) out.push('look-' + k + '--' + n[k].toLowerCase()); });
  return out.join(' ');
}

module.exports = {
  STYLES: STYLES, TRANSITIONS: TRANSITIONS, STORY_FONTS: STORY_FONTS, PALETTES: PALETTES, PALETTE_LABELS: PALETTE_LABELS,
  PALETTE_ORDER: PALETTE_ORDER, PALETTE_HEADS: PALETTE_HEADS, paletteRow: paletteRow, paletteHead: paletteHead, asArray: asArray, XMAS: XMAS, SURVIVAL_PALETTE_CLIMATE: SURVIVAL_PALETTE_CLIMATE, paletteLabel: paletteLabel, isXmas: isXmas, MAPS: MAPS, TIMES: TIMES, TEXT_FX: TEXT_FX, STYLE_TEXT: STYLE_TEXT, DEFAULT_STYLE: DEFAULT_STYLE,
  SKINS: SKINS, WEATHERS: WEATHERS, PRESS: PRESS, INTRO: INTRO, COMPANIONS: COMPANIONS, skinOf: skinOf,
  chapterLook: chapterLook, normalizeLook: normalizeLook, serializeLook: serializeLook, resolveTransition: resolveTransition, lookClass: lookClass, styleOf: styleOf, textFxFor: textFxFor, textFxChars: textFxChars,
};
