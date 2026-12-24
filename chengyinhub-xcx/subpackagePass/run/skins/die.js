const table = require('./table.js');
const { lookOf, palOf } = require('../core/look.js');
const { rgb, lum, contrast, mix } = require('./color.js');

// 骰子的颜色。算法照搬网页 skin.js：res（掷完）、look（没亮时）、vars（故事里那颗小的）。
const OK = '#22b455';
const NO = '#ff3b30';
const CRIT = '#ffc233';
// 骰子里面的光。kind：0 星尘，1 灯笼纸，2 余烬，3 灯管
const LAMP = {
  stardust: { kind: 0, glow: '#cfe0ff', ok: '#3dff86', no: '#ff4a3d', luckGlow: '#ffd766' },
  paper: { kind: 1, glow: '#ffb45c', ok: '#6fe07a', no: '#ff5238', luckGlow: '#ffc64a' },
  survival: { kind: 2, glow: '#ff7a2a', ok: '#4dff8a', no: '#ff3a22', luckGlow: '#ffb325' },
  cyber: { kind: 3, glow: '#7fe6ff', ok: '#35ff9a', no: '#ff3b52', luckGlow: '#ffcb2e' },
};
// 幸运面：1～4 颗一颗比一颗暖，满 5 颗才是金
const LUCK = {
  stardust: ['#b98a7c', '#d28d6c', '#ea9358', '#ff9c4a', '#ffd257'],
  paper: ['#b0826a', '#c9835a', '#e0854a', '#f58c42', '#f0bd4a'],
  survival: ['#b27f6c', '#cf7f58', '#ea8044', '#ff8636', '#ffbe32'],
  cyber: ['#b88492', '#d8867e', '#f28a66', '#ff9552', '#ffc926'],
};

// 偏红、偏绿、偏蓝；灰的给空
function hue(hex) {
  const [r, g, b] = rgb(hex);
  const max = Math.max(r, g, b);
  if (max - Math.min(r, g, b) <= 40) return '';
  if (r === max) return 'r';
  return g === max ? 'g' : 'b';
}

// 掷完：过了变绿，没过变红；骰子本身看不清这个颜色，就先翻白。返回 [底, 数字, 棱]
function dieResult(die, passed) {
  const c = passed ? OK : NO;
  const dim = contrast(die[0], c) < 2.6 && lum(die[0]) < 0.7;
  const base = dim || hue(die[0]) === (passed ? 'g' : 'r') ? '#f3f1ed' : die[0];
  let num = c;
  if (lum(base) > 0.4) num = passed ? '#12883b' : '#e0251b';
  return [base, num, mix(base, c, 0.55)];
}

// 没亮时的数字色：背光那一面（底色压暗三成）上看不清，就一步步推深或推浅
function dieInk(die) {
  const [base, num] = die;
  const pale = lum(base) > 0.5;
  if (pale && lum(num) > 0.6) return num; // 白骰子白数字，靠刻痕看清
  const face = mix(base, '#000000', 0.3);
  let ink = num;
  for (let i = 0; i < 12 && contrast(face, ink) < 3.8; i++) {
    const darker = pale || (lum(base) > 0.25 && lum(ink) < lum(base));
    ink = mix(ink, darker ? '#000000' : '#ffffff', 0.12);
  }
  return ink;
}

// 立体骰子要的全部颜色，字段和网页 DSKIN.look() 一样。dk：白骰子要压暗多少，白数字才看得见
function dieLook(look, pal) {
  const l = lookOf(look);
  const die = table[l][palOf(pal)].die;
  const white = lum(die[0]) > 0.5 && lum(die[1]) > 0.6;
  const { kind, glow, ok, no, luckGlow } = LAMP[l];
  return {
    kind,
    dk: white ? 0.555 : 0.8,
    base: die[0],
    ink: dieInk(die),
    edge: die[2],
    glow,
    ok,
    no,
    crit: CRIT,
    luck: LUCK[l],
    gold: LUCK[l][4],
    lglow: luckGlow,
  };
}

// n 颗幸运时，幸运面是什么颜色；没有幸运给 null
function luckTone(look, n) {
  const i = Math.min(5, Math.floor(n)) - 1;
  return i >= 0 ? { color: LUCK[lookOf(look)][i], gold: i === 4 } : null;
}

// 平面小骰子：a 正面，b 侧面，ink 数字，line 棱线
function dieFlat(die) {
  const pale = lum(die[0]) > 0.55;
  return {
    a: die[0],
    b: pale ? mix(die[0], '#8891a3', 0.18) : mix(die[0], '#ffffff', 0.16),
    ink: die[1],
    line: pale && lum(die[2]) > 0.55 ? '#8d95a6' : die[2],
  };
}

module.exports = { OK, NO, CRIT, LAMP, LUCK, dieResult, dieInk, dieLook, luckTone, dieFlat };
