/* 地面的颜色。强调色和副色取自 skins/，这里只放地面自己的：
   DUEL：掷骰。地是透明的，只在故事页的底色上加纹理、光和影，所以跟着五种配色走。数值是原型 stage.js 的 skin()/floor() 跑出来的。
     low 底色 lit 光 ink 颗粒和水光 sh/so 影子 pool 那一摊光多亮 light 浅底 wet 湿 rain 雨 snow 雪 sun 斜阳 neon 灯牌 ruled 红格纸
   LAND：宠物模式和到站。四种实地，照原型 play3d.js 的 GROUND；原型里这四种不随配色变。 */
const { skin } = require('../../skins/index.js');
const { lookOf, palOf, LOOKS, PALS } = require('../../core/look.js');
const { setOf } = require('../scene-pic/scene.js');
const DUEL = {
  stardust: {
    default: { low: [19, 20, 22], lit: [238, 234, 224], ink: [242, 242, 240], sh: '#020202', so: 0.5, pool: 0.27 }, /* ds-ok 画布里的装饰色，照原型 */
    red: { low: [49, 23, 29], lit: [255, 214, 208], ink: [255, 244, 245], sh: '#050203', so: 0.5, pool: 0.27 }, /* ds-ok 画布里的装饰色，照原型 */
    yellow: { low: [49, 42, 20], lit: [248, 232, 188], ink: [255, 251, 239], sh: '#050402', so: 0.5, pool: 0.27 }, /* ds-ok 画布里的装饰色，照原型 */
    blue: { low: [23, 34, 31], lit: [231, 238, 224], ink: [242, 244, 239], sh: '#020303', so: 0.5, pool: 0.27 }, /* ds-ok 画布里的装饰色，照原型 */
    white: { low: [231, 232, 235], lit: [255, 252, 244], ink: [17, 19, 24], sh: '#414142', so: 0.3, pool: 0.22, light: 1 } /* ds-ok 画布里的装饰色，照原型 */
  },
  paper: {
    default: { low: [38, 36, 33], lit: [255, 206, 138], ink: [238, 230, 210], sh: '#040403', so: 0.5, pool: 0.27 }, /* ds-ok 画布里的装饰色，照原型 */
    red: { low: [233, 226, 209], lit: [255, 252, 244], ink: [42, 36, 32], sh: '#413f3b', so: 0.3, pool: 0.22, light: 1, ruled: 1 }, /* ds-ok 画布里的装饰色，照原型 */
    yellow: { low: [216, 199, 162], lit: [255, 252, 244], ink: [46, 36, 22], sh: '#3d382d', so: 0.3, pool: 0.22, light: 1 }, /* ds-ok 画布里的装饰色，照原型 */
    blue: { low: [204, 175, 135], lit: [255, 252, 244], ink: [30, 20, 10], sh: '#393126', so: 0.3, pool: 0.22, light: 1 }, /* ds-ok 画布里的装饰色，照原型 */
    white: { low: [229, 225, 217], lit: [255, 252, 244], ink: [31, 28, 24], sh: '#403f3d', so: 0.3, pool: 0.22, light: 1 } /* ds-ok 画布里的装饰色，照原型 */
  },
  survival: {
    default: { low: [12, 17, 31], lit: [209, 220, 234], ink: [228, 231, 233], sh: '#010203', so: 0.5, pool: 0.22, wet: 1, rain: 1 }, /* ds-ok 画布里的装饰色，照原型 */
    red: { low: [56, 79, 103], lit: [216, 218, 230], ink: [243, 227, 224], sh: '#06080a', so: 0.5, pool: 0.22, wet: 0.8, rain: 0.55 }, /* ds-ok 画布里的装饰色，照原型 */
    yellow: { low: [79, 110, 156], lit: [222, 226, 228], ink: [255, 242, 220], sh: '#080b10', so: 0.5, pool: 0.22, wet: 0.25, sun: 1 }, /* ds-ok 画布里的装饰色，照原型 */
    blue: { low: [70, 88, 112], lit: [212, 225, 232], ink: [234, 240, 230], sh: '#07090b', so: 0.5, pool: 0.22, snow: 1 }, /* ds-ok 画布里的装饰色，照原型 */
    white: { low: [172, 175, 172], lit: [255, 252, 244], ink: [255, 255, 255], sh: '#303130', so: 0.3, pool: 0.22, light: 1, wet: 0.45 } /* ds-ok 画布里的装饰色，照原型 */
  },
  cyber: {
    default: { low: [7, 8, 12], lit: [176, 232, 229], ink: [236, 235, 228], sh: '#010101', so: 0.5, pool: 0.22, wet: 1, neon: 1 }, /* ds-ok 画布里的装饰色，照原型 */
    red: { low: [24, 22, 41], lit: [221, 224, 242], ink: [255, 241, 236], sh: '#020204', so: 0.5, pool: 0.22, wet: 0.7, neon: 0.7 }, /* ds-ok 画布里的装饰色，照原型 */
    yellow: { low: [21, 13, 14], lit: [255, 195, 194], ink: [255, 235, 221], sh: '#020101', so: 0.5, pool: 0.22, wet: 0.6, neon: 0.7 }, /* ds-ok 画布里的装饰色，照原型 */
    blue: { low: [16, 20, 26], lit: [212, 218, 224], ink: [238, 242, 246], sh: '#020203', so: 0.5, pool: 0.22, wet: 0.8, neon: 0.4 }, /* ds-ok 画布里的装饰色，照原型 */
    white: { low: [12, 17, 26], lit: [178, 237, 241], ink: [255, 255, 255], sh: '#010203', so: 0.5, pool: 0.22, wet: 0.2, neon: 0.18 } /* ds-ok 画布里的装饰色，照原型 */
  }
};
const LAND = {
  paper: { kind: 'paper', sky: '#d3be93', g1: '#e9dcbb', g2: '#c9b384', acc: '#ae3826', sh: '#4a3110', so: .34, step: .16, life: 6, dust: { color: '#fffaf0', n: 40, size: .5, fall: -.6 } }, /* ds-ok 画布里的装饰色，照原型 */
  cyber: { kind: 'city', sky: '#0c0f15', g1: '#262c37', g2: '#0b0e14', acc: '#ff6cc3', sh: '#000000', so: .5, step: .16, life: 6, dust: null }, /* ds-ok 画布里的装饰色，照原型 */
  survival: { kind: 'snow', sky: '#6f88a3', g1: '#f1f6fa', g2: '#b4c6d7', acc: '#d3591b', sh: '#2c4664', so: .32, step: .3, life: 14, dust: { color: '#ffffff', n: 170, size: .75, fall: -4.2 } }, /* ds-ok 画布里的装饰色，照原型 */
  stardust: { kind: 'space', sky: '#04050b', g1: '#04050b', g2: '#04050b', acc: '#ffd27a', sh: '#000000', so: 0, step: .5, life: 6, float: 1, dust: { color: '#cfd6ff', n: 36, size: .35, fall: .5 } } /* ds-ok 画布里的装饰色，照原型 */
};
/* 掷骰时纸本用的那张纸，照原型 PAPER */
const SHEET = {
  default: { base: [28, 26, 24], cloud: .035, grain: 3, n: 240, len: [6, 26], a: [.05, .10], dark: [86, 74, 58], pale: [120, 108, 86], gold: 70 },
  blue: { base: [210, 178, 134], light: 1, cloud: .03, grain: 2.5, n: 3000, len: [2, 10], a: [.10, .20], dark: [140, 104, 64], pale: [236, 212, 176], speck: 90 },
  red: { base: [242, 234, 216], light: 1, cloud: .025, grain: 1.6, n: 700, len: [8, 34], a: [.07, .14], dark: [190, 174, 144], pale: [255, 252, 244] },
  yellow: { base: [228, 208, 166], light: 1, cloud: .045, grain: 2, n: 900, len: [4, 18], a: [.08, .15], dark: [170, 140, 96], pale: [244, 232, 204], fox: 1 },
  white: { base: [244, 240, 230], light: 1, cloud: .055, grain: 1.2, n: 800, len: [24, 96], a: [.06, .12], dark: [180, 170, 150], pale: [255, 255, 255], thin: 1 }
};
/* 纸本远处那座城往后淡成什么颜色：网页取故事那一屏上沿的平均色，这是跑出来的数 */
const BACK = { default: [37, 36, 33], red: [237, 229, 213], yellow: [220, 202, 165], blue: [207, 178, 137], white: [234, 230, 222] };
const KIND = { stardust: 'star', paper: 'sheet', survival: 'weather', cyber: 'street' };
const cache = {}, WHITE = '#ffffff'; /* ds-ok 画布里的装饰色，照原型 */
/* scene：别的镜头也站在场景图上（宠物模式），默认只有掷骰。
   一种地要的全部颜色。mode：duel 掷骰，free / arrive 实地 */
function theme(look, pal, mode, scene) {
  const l = lookOf(look), p = palOf(pal), set = (scene || mode === 'duel') && setOf(l, p), duel = mode === 'duel' || !!set, key = duel ? l + '.' + p : l + '.land';
  if (cache[key]) return cache[key];
  const c = skin(l, p), base = { key, duel, look: l, pal: p, wet: 0, rain: 0, snow: 0, sun: 0, neon: 0, light: 0, float: 0, dust: null, ac: rgb(c.acc), ac2: rgb(c.acc2) };
  if (set) return cache[key] = { ...base, ...DUEL[l][p], kind: 'pic', step: .16, life: 6, rain: 0, snow: 0, sun: 0, neon: 0, wet: set.wet, sunAt: set.sun, live: set.live };   // 有场景图的：地是图，这里只管影子和倒影
  return cache[key] = duel ? { ...base, kind: KIND[l], step: .16, life: 6, ...DUEL[l][p], sheet: l === 'paper' ? SHEET[p] : null, back: l === 'paper' ? BACK[p] : null } : { ...base, ...LAND[l] };
}
const rgb = c => Array.isArray(c) ? c : [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
const rgba = (c, a) => { const v = rgb(c); return 'rgba(' + v[0] + ',' + v[1] + ',' + v[2] + ',' + (Math.round(a * 1000) / 1000) + ')'; };
module.exports = { LOOKS, PALS, DUEL, LAND, SHEET, theme, rgb, rgba, WHITE };
