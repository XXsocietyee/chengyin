/* 地面的颜色。skins/ 到了以后只换这一个文件，别处不写颜色。
   DUEL：掷骰。地是透明的，只在故事页的底色上加纹理、光和影，所以跟着五种配色走。数值是原型 stage.js 的 skin()/floor() 跑出来的。
     low 底色 lit 光 ink 颗粒和水光 ac/ac2 灯牌 sh/so 影子 pool 那一摊光多亮 light 浅底 wet 湿 rain 雨 snow 雪 sun 斜阳 neon 灯牌 ruled 红格纸
   LAND：宠物模式和到站。四种实地，照原型 play3d.js 的 GROUND；原型里这四种不随配色变。 */
const DUEL = {
  stardust: {
    default: { low: [19, 20, 22], lit: [238, 234, 224], ink: [242, 242, 240], ac: [233, 226, 208], ac2: [154, 160, 170], sh: '#020202', so: 0.5, pool: 0.27 },
    red: { low: [49, 23, 29], lit: [255, 214, 208], ink: [255, 244, 245], ac: [255, 184, 172], ac2: [224, 170, 177], sh: '#050203', so: 0.5, pool: 0.27 },
    yellow: { low: [49, 42, 20], lit: [248, 232, 188], ink: [255, 251, 239], ac: [242, 213, 138], ac2: [223, 205, 154], sh: '#050402', so: 0.5, pool: 0.27 },
    blue: { low: [23, 34, 31], lit: [231, 238, 224], ink: [242, 244, 239], ac: [220, 232, 210], ac2: [166, 180, 171], sh: '#020303', so: 0.5, pool: 0.27 },
    white: { low: [231, 232, 235], lit: [255, 252, 244], ink: [17, 19, 24], ac: [17, 19, 24], ac2: [87, 94, 108], sh: '#414142', so: 0.3, pool: 0.22, light: 1 }
  },
  paper: {
    default: { low: [38, 36, 33], lit: [255, 206, 138], ink: [238, 230, 210], ac: [217, 169, 63], ac2: [168, 156, 128], sh: '#040403', so: 0.5, pool: 0.27 },
    red: { low: [233, 226, 209], lit: [255, 252, 244], ink: [42, 36, 32], ac: [176, 44, 36], ac2: [93, 82, 76], sh: '#413f3b', so: 0.3, pool: 0.22, light: 1, ruled: 1 },
    yellow: { low: [216, 199, 162], lit: [255, 252, 244], ink: [46, 36, 22], ac: [138, 43, 28], ac2: [85, 68, 43], sh: '#3d382d', so: 0.3, pool: 0.22, light: 1 },
    blue: { low: [204, 175, 135], lit: [255, 252, 244], ink: [30, 20, 10], ac: [142, 42, 30], ac2: [42, 30, 18], sh: '#393126', so: 0.3, pool: 0.22, light: 1 },
    white: { low: [229, 225, 217], lit: [255, 252, 244], ink: [31, 28, 24], ac: [176, 48, 42], ac2: [95, 89, 80], sh: '#403f3d', so: 0.3, pool: 0.22, light: 1 }
  },
  survival: {
    default: { low: [12, 17, 31], lit: [209, 220, 234], ink: [228, 231, 233], ac: [255, 138, 61], ac2: [142, 149, 154], sh: '#010203', so: 0.5, pool: 0.22, wet: 1, rain: 1 },
    red: { low: [56, 79, 103], lit: [216, 218, 230], ink: [243, 227, 224], ac: [127, 230, 196], ac2: [176, 138, 134], sh: '#06080a', so: 0.5, pool: 0.22, wet: 0.8, rain: 0.55 },
    yellow: { low: [79, 110, 156], lit: [222, 226, 228], ink: [255, 242, 220], ac: [143, 211, 255], ac2: [205, 179, 138], sh: '#080b10', so: 0.5, pool: 0.22, wet: 0.25, sun: 1 },
    blue: { low: [70, 88, 112], lit: [212, 225, 232], ink: [234, 240, 230], ac: [255, 179, 92], ac2: [149, 163, 146], sh: '#07090b', so: 0.5, pool: 0.22, snow: 1 },
    white: { low: [172, 175, 172], lit: [255, 252, 244], ink: [255, 255, 255], ac: [212, 86, 30], ac2: [71, 86, 99], sh: '#303130', so: 0.3, pool: 0.22, light: 1, wet: 0.45 }
  },
  cyber: {
    default: { low: [7, 8, 12], lit: [176, 232, 229], ink: [236, 235, 228], ac: [243, 230, 0], ac2: [36, 224, 232], sh: '#010101', so: 0.5, pool: 0.22, wet: 1, neon: 1 },
    red: { low: [24, 22, 41], lit: [221, 224, 242], ink: [255, 241, 236], ac: [255, 158, 122], ac2: [143, 184, 255], sh: '#020204', so: 0.5, pool: 0.22, wet: 0.7, neon: 0.7 },
    yellow: { low: [21, 13, 14], lit: [255, 195, 194], ink: [255, 235, 221], ac: [255, 179, 71], ac2: [255, 101, 131], sh: '#020101', so: 0.5, pool: 0.22, wet: 0.6, neon: 0.7 },
    blue: { low: [16, 20, 26], lit: [212, 218, 224], ink: [238, 242, 246], ac: [159, 208, 255], ac2: [153, 162, 173], sh: '#020203', so: 0.5, pool: 0.22, wet: 0.8, neon: 0.4 },
    white: { low: [12, 17, 26], lit: [178, 237, 241], ink: [255, 255, 255], ac: [255, 59, 78], ac2: [0, 194, 209], sh: '#010203', so: 0.5, pool: 0.22, wet: 0.2, neon: 0.18 }
  }
};
const LAND = {
  paper: { kind: 'paper', sky: '#d3be93', g1: '#e9dcbb', g2: '#c9b384', acc: '#ae3826', sh: '#4a3110', so: .34, step: .16, life: 6, dust: { color: '#fffaf0', n: 40, size: .5, fall: -.6 } },
  cyber: { kind: 'city', sky: '#0c0f15', g1: '#262c37', g2: '#0b0e14', acc: '#ff6cc3', sh: '#000000', so: .5, step: .16, life: 6, dust: null },
  survival: { kind: 'snow', sky: '#6f88a3', g1: '#f1f6fa', g2: '#b4c6d7', acc: '#d3591b', sh: '#2c4664', so: .32, step: .3, life: 14, dust: { color: '#ffffff', n: 170, size: .75, fall: -4.2 } },
  stardust: { kind: 'space', sky: '#04050b', g1: '#04050b', g2: '#04050b', acc: '#ffd27a', sh: '#000000', so: 0, step: .5, life: 6, float: 1, dust: { color: '#cfd6ff', n: 36, size: .35, fall: .5 } }
};
/* 掷骰时纸本用的那张纸，照原型 PAPER */
const SHEET = {
  default: { base: [28, 26, 24], cloud: .035, grain: 3, n: 240, len: [6, 26], a: [.05, .10], dark: [86, 74, 58], pale: [120, 108, 86], gold: 70 },
  blue: { base: [210, 178, 134], light: 1, cloud: .03, grain: 2.5, n: 3000, len: [2, 10], a: [.10, .20], dark: [140, 104, 64], pale: [236, 212, 176], speck: 90 },
  red: { base: [242, 234, 216], light: 1, cloud: .025, grain: 1.6, n: 700, len: [8, 34], a: [.07, .14], dark: [190, 174, 144], pale: [255, 252, 244] },
  yellow: { base: [228, 208, 166], light: 1, cloud: .045, grain: 2, n: 900, len: [4, 18], a: [.08, .15], dark: [170, 140, 96], pale: [244, 232, 204], fox: 1 },
  white: { base: [244, 240, 230], light: 1, cloud: .055, grain: 1.2, n: 800, len: [24, 96], a: [.06, .12], dark: [180, 170, 150], pale: [255, 255, 255], thin: 1 }
};
const KIND = { stardust: 'star', paper: 'sheet', survival: 'weather', cyber: 'street' };
const lookOf = l => DUEL[l] ? l : 'stardust', palOf = p => DUEL.paper[p] ? p : 'default';
const cache = {};
/* 一种地要的全部颜色。mode：duel 掷骰，free / arrive 实地 */
function theme(look, pal, mode) {
  const l = lookOf(look), p = palOf(pal), duel = mode === 'duel', key = duel ? l + '.' + p : l + '.land';
  if (cache[key]) return cache[key];
  const base = { key, duel, look: l, pal: p, wet: 0, rain: 0, snow: 0, sun: 0, neon: 0, light: 0, float: 0, dust: null };
  return cache[key] = duel ? { ...base, kind: KIND[l], step: .16, life: 6, ...DUEL[l][p], sheet: l === 'paper' ? SHEET[p] : null } : { ...base, ...LAND[l] };
}
const rgb = c => Array.isArray(c) ? c : [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
const rgba = (c, a) => { const v = rgb(c); return 'rgba(' + v[0] + ',' + v[1] + ',' + v[2] + ',' + (Math.round(a * 1000) / 1000) + ')'; };
const LOOKS = Object.keys(DUEL), PALS = Object.keys(DUEL.stardust);
module.exports = { LOOKS, PALS, DUEL, LAND, SHEET, theme, rgb, rgba };
