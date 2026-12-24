// 一路的收藏:星图徽章 / 邮票 / 天气徽章 / 车票。背包和「这一趟」共用这一份数据、stamps.wxml 和 index.wxss 里的样式
// stamps.js STAMP_KIND:一种外观一种收藏
const STAMP_KIND = {
  paper: { noun: '路上的邮票', unit: '枚', aria: '邮票' },
  stardust: { noun: '星图徽章', unit: '枚', aria: '星图徽章' },
  survival: { noun: '天气徽章', unit: '枚', aria: '天气徽章' },
  cyber: { noun: '一路的车票', unit: '张', aria: '车票' },
};
// 红配色的天气徽章是雨(stamps.js pinEl 回落表 red:'rain',用下面的 PIN_IC.rain)。气候参数 SAND 不在这里改。
const WEATHER_OF = { yellow: 'clear', blue: 'snow', default: 'storm', red: 'rain', white: 'fog' };
const PIN_NAME = { clear: '晴', snow: '雪', storm: '雷暴', rain: '雨', fog: '雾' };
const PIN_SKY = { clear: ['#3E72B0', '#5A8DC6', '#7CAEE0'], snow: ['#AFC4DF', '#7D93AF', '#5C7390'], storm: ['#5D707D', '#3A4851', '#2E3A44'], rain: ['#7B8FA3', '#3E4D5C', '#2A3740'], fog: ['#D7D1C4', '#BDB9AE', '#8A8F8A'] }; /* ds-ok 原型 stamps.js PIN_SKY 天色 */
const DICE_SKY = { clear: ['#2D5A9C', '#4E7DBC', '#A6C0E2'], snow: ['#AFC4DF', '#7D93AF', '#5C7390'], storm: ['#1A2233', '#10172A', '#090D18'], rain: ['#7C98B6', '#557290', '#3D566F'], fog: ['#BDB9AE', '#C1C5C4', '#7B8784'] }; /* ds-ok 掷骰局的天色,原型 WX */
const W = 'white';
const PIN_IC = {
  clear: '<g fill="' + W + '"><circle cx="24" cy="24" r="8.5"/></g><g stroke="' + W + '" stroke-width="3" stroke-linecap="round"><path d="M24 5v5M24 38v5M5 24h5M38 24h5M10.6 10.6l3.5 3.5M33.9 33.9l3.5 3.5M37.4 10.6l-3.5 3.5M14.1 33.9l-3.5 3.5"/></g>',
  snow: '<g stroke="' + W + '" stroke-width="2.8" stroke-linecap="round" fill="none"><path d="M24 6v36M8.4 15l31.2 18M8.4 33l31.2-18M19 9l5 4 5-4M19 39l5-4 5 4M9 21l6-1-2-6M39 27l-6 1 2 6M39 21l-6-1 2-6M9 27l6 1-2 6"/></g>',
  storm: '<path fill="' + W + '" d="M14 30h21a7 7 0 0 0 .7-14A10.5 10.5 0 0 0 15.6 18 6 6 0 0 0 14 30z"/><path fill="#FFD54A" d="M25 26l-6 10h5l-3 9 9-12h-5l3-7z"/>', /* ds-ok 原型雷暴闪电 */
  rain: '<path fill="' + W + '" d="M14 28h21a7 7 0 0 0 .7-14A10.5 10.5 0 0 0 15.6 16 6 6 0 0 0 14 28z"/><g stroke="' + W + '" stroke-width="2.6" stroke-linecap="round"><path d="M17 33l-2 6M24 33l-2 6M31 33l-2 6"/></g>',
  fog: '<path fill="' + W + '" d="M14 24h21a7 7 0 0 0 .7-14A10.5 10.5 0 0 0 15.6 12 6 6 0 0 0 14 24z"/><g stroke="' + W + '" stroke-width="2.8" stroke-linecap="round"><path d="M9 30h30M13 36h24M17 42h16"/></g>',
};

const svgUri = (svg) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
// core.js rng:同一站永远画同一片星座
function rng(seed) { let a = seed >>> 0 || 1; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
/** stamps.js tokEl 的小号(已落定:连线画完、星点亮起;小号不画外圈字) */
function tokSky(i, name) {
  const r = rng(i * 977 + String(name || '').length * 131 + 7), n = 5 + (r() * 3 | 0), pts = [], a0 = r() * 6.28;
  for (let k = 0; k < n; k++) { const a = a0 + k / n * 5.6 + (r() - 0.5) * 0.5, rad = 10 + r() * 22; pts.push([50 + Math.cos(a) * rad, 50 + Math.sin(a) * rad * 0.92]); }
  const f = (v) => v.toFixed(1), m = pts[(n / 2) | 0];
  const d = 'M' + pts.map((p) => f(p[0]) + ' ' + f(p[1])).join('L');
  const br = 'M' + f(m[0]) + ' ' + f(m[1]) + 'L' + f(50 + (r() - 0.5) * 12) + ' ' + f(50 + (r() - 0.5) * 12);
  const stars = pts.map((p, k) => '<circle cx="' + f(p[0]) + '" cy="' + f(p[1]) + '" r="' + f(k === 0 ? 2.1 : 0.9 + r() * 1) + '" fill="' + W + '"/>').join('');
  let dust = '';
  for (let k = 0; k < 14; k++) { const a = r() * 6.28, rr = r() * 34; dust += '<circle cx="' + f(50 + Math.cos(a) * rr) + '" cy="' + f(50 + Math.sin(a) * rr) + '" r="' + (0.25 + r() * 0.35).toFixed(2) + '" fill="rgba(255,255,255,' + (0.35 + r() * 0.4).toFixed(2) + ')"/>'; }
  const line = 'fill="none" stroke="rgba(255,255,255,.86)" stroke-width=".6" stroke-linecap="round" stroke-linejoin="round"';
  return svgUri('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">' + dust + '<path ' + line + ' d="' + d + '"/><path ' + line + ' d="' + br + '"/>' + stars + '</svg>');
}

/** 背包材质:作者单选了背包款式(look-bag--<款>,theme-look SKINS)用那一款,否则跟随风格 */
function bagSkin(lookClass) { const m = /look-bag--(stardust|paper|survival|cyber)\b/.exec(String(lookClass || '')); return m ? m[1] : ''; }
function lookFamily(lookClass) {
  const skin = bagSkin(lookClass); if (skin) return skin;
  const c = ' ' + String(lookClass || '') + ' ';
  if (c.indexOf(' look--stardust ') >= 0) return 'stardust';
  if (c.indexOf(' look--survival ') >= 0) return 'survival';
  if (c.indexOf(' look--cyber ') >= 0) return 'cyber';
  return 'paper';   // stamps.js stampFam():认不出的外观发邮票
}
/** 开了掷骰的主题:play-look.js 在外观类后面加 look-dice */
const isDice = (lookClass) => /(^|\s)look-dice(\s|$)/.test(String(lookClass || ''));
function lookPalette(lookClass) { const m = /look-palette--([a-z]+)/.exec(String(lookClass || '')); return m ? m[1] : 'default'; }

/** 数组或类数组对象(经页面 → 组件属性转一手时,嵌套数组可能以 {0:…,1:…} 进来,Array.isArray 为假)→ 真数组。
 *  proto/pop-geometry-1208:原来直接 Array.isArray 判,类数组被当成空 —— 背包读数卡三格全是「—」、邮票「0 / 0 枚」。 */
function toList(v) {
  if (Array.isArray(v)) return v;
  if (!v || typeof v !== 'object') return [];
  return Object.keys(v).filter((k) => /^\d+$/.test(k)).sort((a, b) => a - b).map((k) => v[k]);
}

/** 走完的站 → 本外观的收藏(stamps.js stampEl(st, true));圣诞配色另有自己的徽章(xmas 车道),这里不发 */
function stampModel(nodes, lookClass, city) {
  const dice = isDice(lookClass);
  const list = toList(nodes);
  const fam = lookFamily(lookClass), pal = lookPalette(lookClass), kind = STAMP_KIND[fam];
  const chapters = [];
  list.forEach((n) => { const k = n && n.chapterId != null ? String(n.chapterId) : ''; if (chapters.indexOf(k) < 0) chapters.push(k); });
  const weather = PIN_IC[WEATHER_OF[pal]] ? WEATHER_OF[pal] : 'storm';
  const sky = (dice ? DICE_SKY : PIN_SKY)[weather];
  const rows = [];
  list.forEach((n, i) => {
    if (!n || !n.done || n.skipped || (dice && n.completionMode === 'SKIPPED')) return;
    const name = String(n.name || '').slice(0, 12), nn = String(i + 1).padStart(2, '0');
    const no = dice && String(city || '').length > 2 ? nn : 'No.' + nn;   // 掷骰局:地名长就只留号码,一行放得下
    const row = { key: String(n.id != null ? n.id : i), name, no, pic: (dice && String(n.picUrl || '').split(',')[0].trim()) || n.photo || n.imgUrl || '', city: String(city || '') };
    if (fam === 'stardust') row.sky = tokSky(i, n.name);
    else if (fam === 'cyber') row.line = chapters.indexOf(n && n.chapterId != null ? String(n.chapterId) : '') + 1;
    rows.push(row);
  });
  return {
    fam, kind, rows, total: list.length, hidden: pal === 'xmas',
    weather, weatherName: PIN_NAME[weather],
    pinStyle: '--s0:' + sky[0] + ';--s1:' + sky[1] + ';--s2:' + sky[2],
    pinIc: svgUri('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">' + PIN_IC[weather] + '</svg>'),
  };
}

module.exports = { toList, svgUri, stampModel, bagSkin, lookFamily, lookPalette, isDice };
